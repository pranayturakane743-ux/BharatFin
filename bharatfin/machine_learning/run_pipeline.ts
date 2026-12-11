import fs from 'fs';
import path from 'path';

interface RawRecord {
  customer_id: number;
  name: string;
  age: number;
  employment_type: string;
  monthly_income: number;
  credit_score: number;
  dependents: number;
  year: number; // renamed from 'month'
  rent: number;
  groceries: number;
  transport: number;
  utilities: number;
  entertainment: number;
  loan_emi: number;
  monthly_savings: number;
  account_balance: number;
  transactions_per_month: number;
  avg_transaction_amount: number;
  fraud_flag: number;
  financial_crisis_flag: number;
  emi_to_income: number;
  savings_rate: number;
  balance_to_income: number;
  total_monthly_expenses: number;
  discretionary_spending: number;
  loan_approval_status: number;
  loan_risk_score: number;
  loan_risk_category: string;
  financial_ai_customer_segment: string;
}

const RAW_CSV_PATH = path.resolve(
  'machine_learning/datasets/raw/Financial_AI_Final_Dataset_300_People.csv'
);
const PROCESSED_CSV_PATH = path.resolve(
  'machine_learning/datasets/processed/bharatfin_processed_dataset.csv'
);
const QUALITY_REPORT_PATH = path.resolve(
  'machine_learning/datasets/dataset_documentation/data_quality_report.json'
);
const TRAINED_MODELS_PATH = path.resolve('src/data/trainedModels.json');

const EMPLOYMENT_CATEGORIES = ['salaried', 'self_employed', 'business'] as const;

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function round(val: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

function mean(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function std(arr: number[], avg?: number): number {
  if (arr.length <= 1) return 1;
  const m = avg ?? mean(arr);
  const variance = arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length;
  return Math.sqrt(variance) || 1;
}

function pearson(x: number[], y: number[]): number {
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < x.length; i++) {
    const a = x[i] - mx;
    const b = y[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const denom = Math.sqrt(dx * dy);
  return denom === 0 ? 0 : num / denom;
}

function countIqrOutliers(values: number[]): { count: number; lowerFence: number; upperFence: number } {
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const count = sorted.filter((v) => v < lowerFence || v > upperFence).length;
  return { count, lowerFence: round(lowerFence, 2), upperFence: round(upperFence, 2) };
}

function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

// Deterministic PRNG (Mulberry32) for 100% reproducible splits and tree bagging
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Scaler {
  means: number[];
  stds: number[];
}

function fitScaler(X: number[][]): Scaler {
  const cols = X[0].length;
  const means: number[] = [];
  const stds: number[] = [];
  for (let j = 0; j < cols; j++) {
    const col = X.map((row) => row[j]);
    const m = mean(col);
    means.push(m);
    stds.push(std(col, m));
  }
  return { means, stds };
}

function transformScaler(X: number[][], scaler: Scaler): number[][] {
  return X.map((row) =>
    row.map((val, j) => (val - scaler.means[j]) / (scaler.stds[j] || 1))
  );
}

interface BinaryMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  rocAuc: number;
  prAuc: number;
  threshold: number;
  confusionMatrix: { tp: number; fp: number; tn: number; fn: number };
}

function evaluateBinary(yTrue: number[], yProb: number[], threshold = 0.5): BinaryMetrics {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (let i = 0; i < yTrue.length; i++) {
    const pred = yProb[i] >= threshold ? 1 : 0;
    if (yTrue[i] === 1 && pred === 1) tp++;
    else if (yTrue[i] === 0 && pred === 1) fp++;
    else if (yTrue[i] === 0 && pred === 0) tn++;
    else fn++;
  }
  const accuracy = (tp + tn) / Math.max(1, yTrue.length);
  const precision = tp / Math.max(1, tp + fp);
  const recall = tp / Math.max(1, tp + fn);
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  // ROC-AUC and PR-AUC via sorted thresholds
  const pairs = yTrue
    .map((y, idx) => ({ y, p: yProb[idx] }))
    .sort((a, b) => b.p - a.p);
  const totalPos = yTrue.filter((v) => v === 1).length;
  const totalNeg = yTrue.length - totalPos;

  let rocAuc = 0.5;
  let prAuc = 0;

  if (totalPos > 0 && totalNeg > 0) {
    let curTp = 0;
    let curFp = 0;
    let prevTpr = 0;
    let prevFpr = 0;
    let prevRecall = 0;
    rocAuc = 0;
    prAuc = 0;

    for (let i = 0; i < pairs.length; i++) {
      if (pairs[i].y === 1) curTp++;
      else curFp++;

      const isLastOrDiff = i === pairs.length - 1 || pairs[i + 1].p !== pairs[i].p;
      if (isLastOrDiff) {
        const tpr = curTp / totalPos;
        const fpr = curFp / totalNeg;
        const prec = curTp / (curTp + curFp);
        rocAuc += ((fpr - prevFpr) * (tpr + prevTpr)) / 2;
        prAuc += (tpr - prevRecall) * prec;
        prevTpr = tpr;
        prevFpr = fpr;
        prevRecall = tpr;
      }
    }
  }

  return {
    accuracy: round(accuracy, 4),
    precision: round(precision, 4),
    recall: round(recall, 4),
    f1: round(f1, 4),
    rocAuc: round(rocAuc, 4),
    prAuc: round(prAuc, 4),
    threshold: round(threshold, 3),
    confusionMatrix: { tp, fp, tn, fn },
  };
}

function findBestF1Threshold(yTrue: number[], yProb: number[]): number {
  let bestTh = 0.5;
  let bestF1 = -1;
  for (let t = 0.15; t <= 0.85; t += 0.05) {
    const m = evaluateBinary(yTrue, yProb, t);
    if (m.f1 > bestF1) {
      bestF1 = m.f1;
      bestTh = t;
    }
  }
  return round(bestTh, 2);
}

interface LogisticModel {
  weights: number[];
  bias: number;
  scaler: Scaler;
  featureNames: string[];
  threshold: number;
}

function trainLogisticRegression(
  XTrainRaw: number[][],
  yTrain: number[],
  featureNames: string[],
  options: { lr?: number; epochs?: number; l2?: number; balanced?: boolean } = {}
): LogisticModel {
  const scaler = fitScaler(XTrainRaw);
  const X = transformScaler(XTrainRaw, scaler);
  const n = X.length;
  const d = X[0].length;
  const weights = new Array<number>(d).fill(0);
  let bias = 0;

  const lr = options.lr ?? 0.15;
  const epochs = options.epochs ?? 700;
  const l2 = options.l2 ?? 0.01;

  const posCount = yTrain.filter((y) => y === 1).length;
  const negCount = n - posCount;
  const wPos = options.balanced && posCount > 0 ? n / (2 * posCount) : 1;
  const wNeg = options.balanced && negCount > 0 ? n / (2 * negCount) : 1;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array<number>(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      let z = bias;
      for (let j = 0; j < d; j++) z += weights[j] * X[i][j];
      const p = sigmoid(z);
      const sw = yTrain[i] === 1 ? wPos : wNeg;
      const err = (p - yTrain[i]) * sw;
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * X[i][j];
    }
    bias -= (lr * gradB) / n;
    for (let j = 0; j < d; j++) {
      weights[j] -= lr * (gradW[j] / n + l2 * weights[j]);
    }
  }

  return {
    weights: weights.map((w) => round(w, 6)),
    bias: round(bias, 6),
    scaler: {
      means: scaler.means.map((v) => round(v, 6)),
      stds: scaler.stds.map((v) => round(v, 6)),
    },
    featureNames,
    threshold: 0.5,
  };
}

function predictLogistic(model: LogisticModel, XRaw: number[][]): number[] {
  const X = transformScaler(XRaw, model.scaler);
  return X.map((row) => {
    let z = model.bias;
    for (let j = 0; j < row.length; j++) z += model.weights[j] * row[j];
    return sigmoid(z);
  });
}

// Decision Tree Node (used for Random Forest & Gradient Boosted Trees)
interface TreeNode {
  leaf: boolean;
  value: number;
  featureIndex?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

function buildClassificationTree(
  X: number[][],
  y: number[],
  sampleWeights: number[],
  depth: number,
  maxDepth: number,
  minSamplesSplit: number,
  maxFeatures: number,
  rng: () => number
): TreeNode {
  let wPos = 0;
  let wTotal = 0;
  for (let i = 0; i < y.length; i++) {
    wTotal += sampleWeights[i];
    if (y[i] === 1) wPos += sampleWeights[i];
  }
  const prob = wTotal > 0 ? wPos / wTotal : 0;

  if (depth >= maxDepth || y.length < minSamplesSplit || prob <= 0.001 || prob >= 0.999) {
    return { leaf: true, value: prob };
  }

  const d = X[0].length;
  const featureIndices = Array.from({ length: d }, (_, idx) => idx);
  for (let i = featureIndices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [featureIndices[i], featureIndices[j]] = [featureIndices[j], featureIndices[i]];
  }
  const candidateFeatures = featureIndices.slice(0, Math.min(maxFeatures, d));

  const parentGini = 1 - prob * prob - (1 - prob) * (1 - prob);
  let bestGain = 0;
  let bestFeat = -1;
  let bestThresh = 0;

  for (const feat of candidateFeatures) {
    const vals = X.map((r) => r[feat]).sort((a, b) => a - b);
    // Test 10 quantile thresholds for fast deterministic splitting
    for (let q = 1; q <= 10; q++) {
      const thresh = vals[Math.floor((q / 11) * vals.length)];
      let lPos = 0;
      let lTot = 0;
      let rPos = 0;
      let rTot = 0;
      for (let i = 0; i < X.length; i++) {
        if (X[i][feat] <= thresh) {
          lTot += sampleWeights[i];
          if (y[i] === 1) lPos += sampleWeights[i];
        } else {
          rTot += sampleWeights[i];
          if (y[i] === 1) rPos += sampleWeights[i];
        }
      }
      if (lTot === 0 || rTot === 0) continue;
      const lp = lPos / lTot;
      const rp = rPos / rTot;
      const lGini = 1 - lp * lp - (1 - lp) * (1 - lp);
      const rGini = 1 - rp * rp - (1 - rp) * (1 - rp);
      const gain = parentGini - (lTot / wTotal) * lGini - (rTot / wTotal) * rGini;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeat = feat;
        bestThresh = thresh;
      }
    }
  }

  if (bestFeat === -1 || bestGain < 1e-5) {
    return { leaf: true, value: prob };
  }

  const lX: number[][] = [];
  const ly: number[] = [];
  const lw: number[] = [];
  const rX: number[][] = [];
  const ry: number[] = [];
  const rw: number[] = [];
  for (let i = 0; i < X.length; i++) {
    if (X[i][bestFeat] <= bestThresh) {
      lX.push(X[i]);
      ly.push(y[i]);
      lw.push(sampleWeights[i]);
    } else {
      rX.push(X[i]);
      ry.push(y[i]);
      rw.push(sampleWeights[i]);
    }
  }

  return {
    leaf: false,
    value: prob,
    featureIndex: bestFeat,
    threshold: bestThresh,
    left: buildClassificationTree(lX, ly, lw, depth + 1, maxDepth, minSamplesSplit, maxFeatures, rng),
    right: buildClassificationTree(rX, ry, rw, depth + 1, maxDepth, minSamplesSplit, maxFeatures, rng),
  };
}

function predictTree(node: TreeNode, row: number[]): number {
  let cur = node;
  while (!cur.leaf && cur.featureIndex !== undefined && cur.threshold !== undefined) {
    cur = row[cur.featureIndex] <= cur.threshold ? cur.left! : cur.right!;
  }
  return cur.value;
}

function trainRandomForestClassifier(
  X: number[][],
  y: number[],
  nTrees = 25,
  maxDepth = 5,
  balanced = true,
  seed = 42
): TreeNode[] {
  const rng = mulberry32(seed);
  const n = X.length;
  const d = X[0].length;
  const maxFeatures = Math.max(2, Math.round(Math.sqrt(d)));
  const posCount = y.filter((v) => v === 1).length;
  const negCount = n - posCount;
  const wPos = balanced && posCount > 0 ? n / (2 * posCount) : 1;
  const wNeg = balanced && negCount > 0 ? n / (2 * negCount) : 1;

  const trees: TreeNode[] = [];
  for (let t = 0; t < nTrees; t++) {
    const bX: number[][] = [];
    const by: number[] = [];
    const bw: number[] = [];
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(rng() * n);
      bX.push(X[idx]);
      by.push(y[idx]);
      bw.push(y[idx] === 1 ? wPos : wNeg);
    }
    trees.push(buildClassificationTree(bX, by, bw, 0, maxDepth, 12, maxFeatures, rng));
  }
  return trees;
}

function predictRandomForest(trees: TreeNode[], X: number[][]): number[] {
  return X.map((row) => mean(trees.map((tree) => predictTree(tree, row))));
}

// Regression tree for Gradient Boosted Trees (XGBoost-style) and Random Forest Regression
function buildRegressionTree(
  X: number[][],
  residuals: number[],
  depth: number,
  maxDepth: number,
  minSamplesSplit: number,
  maxFeatures: number,
  rng: () => number
): TreeNode {
  const avg = mean(residuals);
  if (depth >= maxDepth || residuals.length < minSamplesSplit) {
    return { leaf: true, value: avg };
  }
  const d = X[0].length;
  const feats = Array.from({ length: d }, (_, idx) => idx);
  for (let i = feats.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [feats[i], feats[j]] = [feats[j], feats[i]];
  }
  const cand = feats.slice(0, Math.min(maxFeatures, d));
  const totalSse = residuals.reduce((s, v) => s + (v - avg) ** 2, 0);
  let bestReduction = 0;
  let bestFeat = -1;
  let bestThresh = 0;

  for (const feat of cand) {
    const vals = X.map((r) => r[feat]).sort((a, b) => a - b);
    for (let q = 1; q <= 9; q++) {
      const thresh = vals[Math.floor((q / 10) * vals.length)];
      let lSum = 0;
      let lCnt = 0;
      let rSum = 0;
      let rCnt = 0;
      for (let i = 0; i < X.length; i++) {
        if (X[i][feat] <= thresh) {
          lSum += residuals[i];
          lCnt++;
        } else {
          rSum += residuals[i];
          rCnt++;
        }
      }
      if (lCnt < 4 || rCnt < 4) continue;
      const lMean = lSum / lCnt;
      const rMean = rSum / rCnt;
      let sse = 0;
      for (let i = 0; i < X.length; i++) {
        const diff = X[i][feat] <= thresh ? residuals[i] - lMean : residuals[i] - rMean;
        sse += diff * diff;
      }
      const reduction = totalSse - sse;
      if (reduction > bestReduction) {
        bestReduction = reduction;
        bestFeat = feat;
        bestThresh = thresh;
      }
    }
  }

  if (bestFeat === -1 || bestReduction < 1e-6) {
    return { leaf: true, value: avg };
  }

  const lX: number[][] = [];
  const lr: number[] = [];
  const rX: number[][] = [];
  const rr: number[] = [];
  for (let i = 0; i < X.length; i++) {
    if (X[i][bestFeat] <= bestThresh) {
      lX.push(X[i]);
      lr.push(residuals[i]);
    } else {
      rX.push(X[i]);
      rr.push(residuals[i]);
    }
  }
  return {
    leaf: false,
    value: avg,
    featureIndex: bestFeat,
    threshold: bestThresh,
    left: buildRegressionTree(lX, lr, depth + 1, maxDepth, minSamplesSplit, maxFeatures, rng),
    right: buildRegressionTree(rX, rr, depth + 1, maxDepth, minSamplesSplit, maxFeatures, rng),
  };
}

interface GbtModel {
  baseLogOdds: number;
  learningRate: number;
  trees: TreeNode[];
}

function trainGradientBoostedClassifier(
  X: number[][],
  y: number[],
  rounds = 35,
  learningRate = 0.12,
  maxDepth = 3,
  seed = 99
): GbtModel {
  const rng = mulberry32(seed);
  const posRate = Math.min(0.99, Math.max(0.01, mean(y)));
  const baseLogOdds = Math.log(posRate / (1 - posRate));
  const rawPreds = new Array<number>(y.length).fill(baseLogOdds);
  const trees: TreeNode[] = [];
  const d = X[0].length;

  const posCount = y.filter((v) => v === 1).length;
  const posWeight = posCount > 0 ? Math.min(4, (y.length - posCount) / posCount) : 1;

  for (let r = 0; r < rounds; r++) {
    const pseudoResiduals = y.map((yi, i) => {
      const p = sigmoid(rawPreds[i]);
      const w = yi === 1 ? posWeight : 1;
      return (yi - p) * w;
    });
    const tree = buildRegressionTree(X, pseudoResiduals, 0, maxDepth, 15, d, rng);
    trees.push(tree);
    for (let i = 0; i < X.length; i++) {
      rawPreds[i] += learningRate * predictTree(tree, X[i]);
    }
  }
  return { baseLogOdds, learningRate, trees };
}

function predictGbt(model: GbtModel, X: number[][]): number[] {
  return X.map((row) => {
    let score = model.baseLogOdds;
    for (const tree of model.trees) {
      score += model.learningRate * predictTree(tree, row);
    }
    return sigmoid(score);
  });
}

// Ridge Linear Regression (via gradient descent on standardized features)
interface LinearRegressionModel {
  weights: number[];
  bias: number;
  scaler: Scaler;
  featureNames: string[];
}

function trainLinearRegression(
  XRaw: number[][],
  y: number[],
  featureNames: string[],
  lr = 0.08,
  epochs = 800,
  l2 = 0.005
): LinearRegressionModel {
  const scaler = fitScaler(XRaw);
  const X = transformScaler(XRaw, scaler);
  const n = X.length;
  const d = X[0].length;
  const weights = new Array<number>(d).fill(0);
  let bias = mean(y);

  for (let e = 0; e < epochs; e++) {
    const gradW = new Array<number>(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      let pred = bias;
      for (let j = 0; j < d; j++) pred += weights[j] * X[i][j];
      const err = pred - y[i];
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * X[i][j];
    }
    bias -= (lr * gradB) / n;
    for (let j = 0; j < d; j++) {
      weights[j] -= lr * (gradW[j] / n + l2 * weights[j]);
    }
  }

  return {
    weights: weights.map((w) => round(w, 4)),
    bias: round(bias, 4),
    scaler: {
      means: scaler.means.map((v) => round(v, 4)),
      stds: scaler.stds.map((v) => round(v, 4)),
    },
    featureNames,
  };
}

function predictLinear(model: LinearRegressionModel, XRaw: number[][]): number[] {
  const X = transformScaler(XRaw, model.scaler);
  return X.map((row) => {
    let pred = model.bias;
    for (let j = 0; j < row.length; j++) pred += model.weights[j] * row[j];
    return pred;
  });
}

function evaluateRegression(yTrue: number[], yPred: number[]) {
  const n = yTrue.length;
  const yAvg = mean(yTrue);
  let absErr = 0;
  let sqErr = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const e = yTrue[i] - yPred[i];
    absErr += Math.abs(e);
    sqErr += e * e;
    ssTot += (yTrue[i] - yAvg) ** 2;
  }
  const mae = absErr / Math.max(1, n);
  const rmse = Math.sqrt(sqErr / Math.max(1, n));
  const r2 = ssTot > 0 ? 1 - sqErr / ssTot : 0;
  return { mae: round(mae, 2), rmse: round(rmse, 2), r2: round(r2, 4) };
}

function trainRandomForestRegressor(
  X: number[][],
  y: number[],
  nTrees = 20,
  maxDepth = 6,
  seed = 77
): TreeNode[] {
  const rng = mulberry32(seed);
  const n = X.length;
  const d = X[0].length;
  const maxFeat = Math.max(2, Math.round(d * 0.7));
  const trees: TreeNode[] = [];
  for (let t = 0; t < nTrees; t++) {
    const bX: number[][] = [];
    const by: number[] = [];
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(rng() * n);
      bX.push(X[idx]);
      by.push(y[idx]);
    }
    trees.push(buildRegressionTree(bX, by, 0, maxDepth, 10, maxFeat, rng));
  }
  return trees;
}

function euclidean(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}

function runKMeans(XRaw: number[][], k = 4, seed = 21) {
  const rng = mulberry32(seed);
  const scaler = fitScaler(XRaw);
  const X = transformScaler(XRaw, scaler);
  const n = X.length;
  const d = X[0].length;

  // Deterministic k-means++ initialization
  const centroids: number[][] = [];
  centroids.push([...X[Math.floor(rng() * n)]]);
  while (centroids.length < k) {
    const dists = X.map((row) =>
      Math.min(...centroids.map((c) => euclidean(row, c) ** 2))
    );
    const total = dists.reduce((a, b) => a + b, 0);
    let r = rng() * total;
    let chosen = 0;
    for (let i = 0; i < n; i++) {
      r -= dists[i];
      if (r <= 0) {
        chosen = i;
        break;
      }
    }
    centroids.push([...X[chosen]]);
  }

  let assignments = new Array<number>(n).fill(0);
  for (let iter = 0; iter < 40; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const dist = euclidean(X[i], centroids[c]);
        if (dist < bestDist) {
          bestDist = dist;
          bestC = c;
        }
      }
      if (assignments[i] !== bestC) {
        assignments[i] = bestC;
        changed = true;
      }
    }
    if (!changed) break;
    for (let c = 0; c < k; c++) {
      const members = X.filter((_, idx) => assignments[idx] === c);
      if (members.length === 0) continue;
      for (let j = 0; j < d; j++) {
        centroids[c][j] = mean(members.map((m) => m[j]));
      }
    }
  }

  // Real Silhouette Score (computed on up to 600 points evenly sampled for fast exactness)
  const step = Math.max(1, Math.floor(n / 600));
  const sampleIdx: number[] = [];
  for (let i = 0; i < n; i += step) sampleIdx.push(i);

  const silScores: number[] = [];
  for (const idx of sampleIdx) {
    const ownCluster = assignments[idx];
    let aSum = 0;
    let aCnt = 0;
    const otherSums = new Map<number, { sum: number; cnt: number }>();

    for (const jdx of sampleIdx) {
      if (idx === jdx) continue;
      const dist = euclidean(X[idx], X[jdx]);
      const c = assignments[jdx];
      if (c === ownCluster) {
        aSum += dist;
        aCnt++;
      } else {
        const prev = otherSums.get(c) ?? { sum: 0, cnt: 0 };
        prev.sum += dist;
        prev.cnt++;
        otherSums.set(c, prev);
      }
    }
    const a = aCnt > 0 ? aSum / aCnt : 0;
    let b = Infinity;
    for (const { sum, cnt } of otherSums.values()) {
      const avgD = sum / cnt;
      if (avgD < b) b = avgD;
    }
    if (b === Infinity) b = 0;
    const s = Math.max(a, b) > 0 ? (b - a) / Math.max(a, b) : 0;
    silScores.push(s);
  }

  const clusterCounts = Array.from({ length: k }, (_, c) =>
    assignments.filter((a) => a === c).length
  );

  // De-standardized centroid summaries for interpretability
  const rawCentroids = Array.from({ length: k }, (_, c) => {
    const members = XRaw.filter((_, idx) => assignments[idx] === c);
    return Array.from({ length: d }, (_, j) => round(mean(members.map((m) => m[j])), 2));
  });

  return {
    k,
    silhouetteScore: round(mean(silScores), 4),
    centroids: centroids.map((c) => c.map((v) => round(v, 4))),
    rawCentroids,
    clusterCounts,
    scaler: {
      means: scaler.means.map((v) => round(v, 4)),
      stds: scaler.stds.map((v) => round(v, 4)),
    },
    assignments,
  };
}

function encodeEmployment(emp: string): [number, number] {
  // Reference category: salaried -> [0, 0], self_employed -> [1, 0], business -> [0, 1]
  return [emp === 'self_employed' ? 1 : 0, emp === 'business' ? 1 : 0];
}

function main() {
  const rawContent = fs.readFileSync(RAW_CSV_PATH, 'utf-8');
  const lines = rawContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const header = parseCsvLine(lines[0]);
  const expectedColumns = [
    'customer_id', 'name', 'age', 'employment_type', 'monthly_income', 'credit_score',
    'dependents', 'month', 'rent', 'groceries', 'transport', 'utilities', 'entertainment',
    'loan_emi', 'monthly_savings', 'account_balance', 'transactions_per_month',
    'avg_transaction_amount', 'fraud_flag', 'financial_crisis_flag', 'emi_to_income',
    'savings_rate', 'balance_to_income', 'total_monthly_expenses', 'discretionary_spending',
    'loan_approval_status', 'loan_risk_score', 'loan_risk_category', 'financial_ai_customer_segment',
  ];

  const missingColumns = expectedColumns.filter((c) => !header.includes(c));
  if (missingColumns.length > 0) {
    throw new Error(`Missing expected columns: ${missingColumns.join(', ')}`);
  }

  let missingCellCount = 0;
  const records: RawRecord[] = [];
  const rawRowSet = new Set<string>();
  let exactDuplicateRows = 0;
  const customerYearSet = new Set<string>();
  let compositeKeyDuplicates = 0;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (rawRowSet.has(line)) exactDuplicateRows++;
    rawRowSet.add(line);

    const cols = parseCsvLine(line);
    if (cols.length !== header.length) continue;
    for (const c of cols) {
      if (c === '' || c.toLowerCase() === 'nan' || c.toLowerCase() === 'null') {
        missingCellCount++;
      }
    }

    const get = (name: string) => cols[header.indexOf(name)];
    const rec: RawRecord = {
      customer_id: Number(get('customer_id')),
      name: get('name'),
      age: Number(get('age')),
      employment_type: get('employment_type'),
      monthly_income: Number(get('monthly_income')),
      credit_score: Number(get('credit_score')),
      dependents: Number(get('dependents')),
      year: Number(get('month')), // Renamed month -> year
      rent: Number(get('rent')),
      groceries: Number(get('groceries')),
      transport: Number(get('transport')),
      utilities: Number(get('utilities')),
      entertainment: Number(get('entertainment')),
      loan_emi: Number(get('loan_emi')),
      monthly_savings: Number(get('monthly_savings')),
      account_balance: Number(get('account_balance')),
      transactions_per_month: Number(get('transactions_per_month')),
      avg_transaction_amount: Number(get('avg_transaction_amount')),
      fraud_flag: Number(get('fraud_flag')),
      financial_crisis_flag: Number(get('financial_crisis_flag')),
      emi_to_income: Number(get('emi_to_income')),
      savings_rate: Number(get('savings_rate')),
      balance_to_income: Number(get('balance_to_income')),
      total_monthly_expenses: Number(get('total_monthly_expenses')),
      discretionary_spending: Number(get('discretionary_spending')),
      loan_approval_status: Number(get('loan_approval_status')),
      loan_risk_score: Number(get('loan_risk_score')),
      loan_risk_category: get('loan_risk_category'),
      financial_ai_customer_segment: get('financial_ai_customer_segment'),
    };

    const ck = `${rec.customer_id}_${rec.year}`;
    if (customerYearSet.has(ck)) compositeKeyDuplicates++;
    customerYearSet.add(ck);

    records.push(rec);
  }

  // 1. Structural & Data Quality Diagnostics
  const uniqueCustomers = new Set(records.map((r) => r.customer_id));
  const countsPerCustomer = new Map<number, number>();
  for (const r of records) {
    countsPerCustomer.set(r.customer_id, (countsPerCustomer.get(r.customer_id) ?? 0) + 1);
  }
  const perCustCounts = Array.from(countsPerCustomer.values());
  const years = Array.from(new Set(records.map((r) => r.year))).sort((a, b) => a - b);

  // Financial calculation consistency checks
  const expenseDiffs = records.map((r) => {
    const sum = r.rent + r.groceries + r.transport + r.utilities + r.entertainment + r.loan_emi;
    return Math.abs(sum - r.total_monthly_expenses);
  });
  const discretionaryMatchesEntertainment = records.filter(
    (r) => Math.abs(r.discretionary_spending - r.entertainment) < 0.01
  ).length;
  const emiRatioDiffs = records.map((r) =>
    Math.abs(r.emi_to_income - r.loan_emi / Math.max(1, r.monthly_income))
  );
  const savingsRateDiffs = records.map((r) =>
    Math.abs(r.savings_rate - r.monthly_savings / Math.max(1, r.monthly_income))
  );

  // Target leakage diagnostics
  const corrRiskScoreVsApproval = pearson(
    records.map((r) => r.loan_risk_score),
    records.map((r) => r.loan_approval_status)
  );
  const corrCreditScoreVsApproval = pearson(
    records.map((r) => r.credit_score),
    records.map((r) => r.loan_approval_status)
  );
  const corrEmiRatioVsApproval = pearson(
    records.map((r) => r.emi_to_income),
    records.map((r) => r.loan_approval_status)
  );

  // Class distributions
  const countBy = <T extends string | number>(arr: T[]) => {
    const m: Record<string, number> = {};
    for (const v of arr) m[String(v)] = (m[String(v)] ?? 0) + 1;
    return m;
  };

  const fraudCounts = countBy(records.map((r) => r.fraud_flag));
  const crisisCounts = countBy(records.map((r) => r.financial_crisis_flag));
  const loanApprovalCounts = countBy(records.map((r) => r.loan_approval_status));
  const loanRiskCategoryCounts = countBy(records.map((r) => r.loan_risk_category));
  const segmentCounts = countBy(records.map((r) => r.financial_ai_customer_segment));
  const employmentCounts = countBy(records.map((r) => r.employment_type));

  const outlierSummary = {
    monthly_income: countIqrOutliers(records.map((r) => r.monthly_income)),
    total_monthly_expenses: countIqrOutliers(records.map((r) => r.total_monthly_expenses)),
    account_balance: countIqrOutliers(records.map((r) => r.account_balance)),
    avg_transaction_amount: countIqrOutliers(records.map((r) => r.avg_transaction_amount)),
    loan_emi: countIqrOutliers(records.map((r) => r.loan_emi)),
  };

  const numericRanges = {
    age: { min: Math.min(...records.map((r) => r.age)), max: Math.max(...records.map((r) => r.age)) },
    credit_score: {
      min: round(Math.min(...records.map((r) => r.credit_score)), 1),
      max: round(Math.max(...records.map((r) => r.credit_score)), 1),
    },
    monthly_income: {
      min: round(Math.min(...records.map((r) => r.monthly_income)), 2),
      max: round(Math.max(...records.map((r) => r.monthly_income)), 2),
    },
    account_balance: {
      min: round(Math.min(...records.map((r) => r.account_balance)), 2),
      max: round(Math.max(...records.map((r) => r.account_balance)), 2),
    },
    year: { min: Math.min(...years), max: Math.max(...years) },
  };

  // 2. Write cleaned, anonymized processed dataset (month -> year, PII name dropped)
  const processedHeaders = [
    'customer_id', 'customer_alias', 'age', 'employment_type', 'monthly_income', 'credit_score',
    'dependents', 'year', 'rent', 'groceries', 'transport', 'utilities', 'entertainment',
    'loan_emi', 'monthly_savings', 'account_balance', 'transactions_per_month',
    'avg_transaction_amount', 'fraud_flag', 'financial_crisis_flag', 'emi_to_income',
    'savings_rate', 'balance_to_income', 'total_monthly_expenses', 'discretionary_spending',
    'loan_approval_status', 'loan_risk_score', 'loan_risk_category', 'financial_ai_customer_segment',
  ];
  const processedLines = [processedHeaders.join(',')];
  for (const r of records) {
    const alias = `CUST-${String(r.customer_id).padStart(3, '0')}`;
    processedLines.push(
      [
        r.customer_id,
        alias,
        r.age,
        r.employment_type,
        round(r.monthly_income, 2),
        round(r.credit_score, 2),
        r.dependents,
        r.year,
        round(r.rent, 2),
        round(r.groceries, 2),
        round(r.transport, 2),
        round(r.utilities, 2),
        round(r.entertainment, 2),
        round(r.loan_emi, 2),
        round(r.monthly_savings, 2),
        round(r.account_balance, 2),
        r.transactions_per_month,
        round(r.avg_transaction_amount, 2),
        r.fraud_flag,
        r.financial_crisis_flag,
        round(r.emi_to_income, 6),
        round(r.savings_rate, 6),
        round(r.balance_to_income, 6),
        round(r.total_monthly_expenses, 2),
        round(r.discretionary_spending, 2),
        r.loan_approval_status,
        round(r.loan_risk_score, 4),
        r.loan_risk_category,
        r.financial_ai_customer_segment,
      ].join(',')
    );
  }
  fs.mkdirSync(path.dirname(PROCESSED_CSV_PATH), { recursive: true });
  fs.writeFileSync(PROCESSED_CSV_PATH, processedLines.join('\n'), 'utf-8');

  // 3. Build Customer-Grouped Split (240 train / 60 test customers) & Chronological Split (2021-2024 / 2025-2026)
  const rngSplit = mulberry32(2026);
  const allCustomerIds = Array.from(uniqueCustomers).sort((a, b) => a - b);
  for (let i = allCustomerIds.length - 1; i > 0; i--) {
    const j = Math.floor(rngSplit() * (i + 1));
    [allCustomerIds[i], allCustomerIds[j]] = [allCustomerIds[j], allCustomerIds[i]];
  }
  const testCustomerSet = new Set(allCustomerIds.slice(0, 60));

  const groupTrain = records.filter((r) => !testCustomerSet.has(r.customer_id));
  const groupTest = records.filter((r) => testCustomerSet.has(r.customer_id));

  const chronoTrain = records.filter((r) => r.year <= 2024);
  const chronoTest = records.filter((r) => r.year >= 2025);

  // =========================================================================
  // SERVICE 1: FinGuard AI (Target: fraud_flag)
  // Features: transactions_per_month, avg_transaction_amount, account_balance,
  //           monthly_income, emp_self_employed, emp_business
  // =========================================================================
  const fgFeatures = [
    'transactions_per_month',
    'avg_transaction_amount',
    'account_balance',
    'monthly_income',
    'emp_self_employed',
    'emp_business',
  ];
  const extractFg = (r: RawRecord) => [
    r.transactions_per_month,
    r.avg_transaction_amount,
    r.account_balance,
    r.monthly_income,
    ...encodeEmployment(r.employment_type),
  ];

  const fgXTrain = groupTrain.map(extractFg);
  const fgYTrain = groupTrain.map((r) => r.fraud_flag);
  const fgXTest = groupTest.map(extractFg);
  const fgYTest = groupTest.map((r) => r.fraud_flag);

  const fgLogistic = trainLogisticRegression(fgXTrain, fgYTrain, fgFeatures, {
    balanced: true,
    lr: 0.12,
    epochs: 800,
  });
  const fgLrProbsTrain = predictLogistic(fgLogistic, fgXTrain);
  fgLogistic.threshold = findBestF1Threshold(fgYTrain, fgLrProbsTrain);
  const fgLrProbsTest = predictLogistic(fgLogistic, fgXTest);
  const fgLrMetrics = evaluateBinary(fgYTest, fgLrProbsTest, fgLogistic.threshold);

  const fgRfTrees = trainRandomForestClassifier(fgXTrain, fgYTrain, 30, 5, true, 101);
  const fgRfProbsTest = predictRandomForest(fgRfTrees, fgXTest);
  const fgRfTh = findBestF1Threshold(fgYTrain, predictRandomForest(fgRfTrees, fgXTrain));
  const fgRfMetrics = evaluateBinary(fgYTest, fgRfProbsTest, fgRfTh);

  const fgGbt = trainGradientBoostedClassifier(fgXTrain, fgYTrain, 35, 0.1, 3, 102);
  const fgGbtProbsTest = predictGbt(fgGbt, fgXTest);
  const fgGbtTh = findBestF1Threshold(fgYTrain, predictGbt(fgGbt, fgXTrain));
  const fgGbtMetrics = evaluateBinary(fgYTest, fgGbtProbsTest, fgGbtTh);

  // =========================================================================
  // SERVICE 2: WealthWise AI (Wealth trend, savings growth regression, K-Means segmentation)
  // Features: monthly_income, monthly_savings, savings_rate, age, dependents, emp_self_employed, emp_business
  // =========================================================================
  const wwFeatures = [
    'monthly_income',
    'monthly_savings',
    'savings_rate',
    'age',
    'dependents',
    'emp_self_employed',
    'emp_business',
  ];
  const extractWw = (r: RawRecord) => [
    r.monthly_income,
    r.monthly_savings,
    r.savings_rate,
    r.age,
    r.dependents,
    ...encodeEmployment(r.employment_type),
  ];

  // Predict account_balance on chronological split (2021-2024 -> 2025-2026)
  const wwLinReg = trainLinearRegression(
    chronoTrain.map(extractWw),
    chronoTrain.map((r) => r.account_balance),
    wwFeatures
  );
  const wwLinMetrics = evaluateRegression(
    chronoTest.map((r) => r.account_balance),
    predictLinear(wwLinReg, chronoTest.map(extractWw))
  );
  const wwRfRegTrees = trainRandomForestRegressor(
    chronoTrain.map(extractWw),
    chronoTrain.map((r) => r.account_balance),
    20,
    6,
    201
  );
  const wwRfMetrics = evaluateRegression(
    chronoTest.map((r) => r.account_balance),
    chronoTest.map(extractWw).map((row) => mean(wwRfRegTrees.map((t) => predictTree(t, row))))
  );

  // K-Means wealth clustering (monthly_income, monthly_savings, account_balance, savings_rate)
  const wwClusterFeatures = ['monthly_income', 'monthly_savings', 'account_balance', 'savings_rate'];
  const wwClusterX = records.map((r) => [
    r.monthly_income,
    r.monthly_savings,
    r.account_balance,
    r.savings_rate,
  ]);
  const wwKmeans = runKMeans(wwClusterX, 4, 202);
  // Order wealth clusters by average account_balance ascending so names are meaningful
  const wwClusterMeta = wwKmeans.rawCentroids
    .map((centroid, idx) => ({
      clusterId: idx,
      count: wwKmeans.clusterCounts[idx],
      avgIncome: centroid[0],
      avgSavings: centroid[1],
      avgBalance: centroid[2],
      avgSavingsRate: round(centroid[3] * 100, 1),
      stdCentroid: wwKmeans.centroids[idx],
    }))
    .sort((a, b) => a.avgBalance - b.avgBalance);
  const wwLabels = ['Foundational Builders', 'Steady Accumulators', 'Growth Savers', 'Affluent Reserve Tier'];
  const wwClustersLabeled = wwClusterMeta.map((c, idx) => ({
    ...c,
    label: wwLabels[idx],
  }));

  // =========================================================================
  // SERVICE 3: SpendSmart AI (Expense forecasting + spending clustering)
  // Chronological expense forecast: predict total_monthly_expenses from income, rent, groceries, utilities, loan_emi
  // =========================================================================
  const ssFeatures = [
    'monthly_income',
    'rent',
    'groceries',
    'transport',
    'utilities',
    'entertainment',
    'loan_emi',
  ];
  // Predict next-year total_monthly_expenses from customer's prior-year spending (true temporal forecasting!)
  const byCustomer = new Map<number, RawRecord[]>();
  for (const r of records) {
    const arr = byCustomer.get(r.customer_id) ?? [];
    arr.push(r);
    byCustomer.set(r.customer_id, arr);
  }
  const ssPairTrainX: number[][] = [];
  const ssPairTrainY: number[] = [];
  const ssPairTestX: number[][] = [];
  const ssPairTestY: number[] = [];

  for (const custRows of byCustomer.values()) {
    custRows.sort((a, b) => a.year - b.year);
    for (let i = 0; i < custRows.length - 1; i++) {
      const prev = custRows[i];
      const next = custRows[i + 1];
      const feat = [
        prev.monthly_income,
        prev.rent,
        prev.groceries,
        prev.transport,
        prev.utilities,
        prev.entertainment,
        prev.loan_emi,
      ];
      if (next.year <= 2024) {
        ssPairTrainX.push(feat);
        ssPairTrainY.push(next.total_monthly_expenses);
      } else {
        ssPairTestX.push(feat);
        ssPairTestY.push(next.total_monthly_expenses);
      }
    }
  }

  const ssLinReg = trainLinearRegression(ssPairTrainX, ssPairTrainY, ssFeatures);
  const ssLinMetrics = evaluateRegression(ssPairTestY, predictLinear(ssLinReg, ssPairTestX));
  const ssRfTrees = trainRandomForestRegressor(ssPairTrainX, ssPairTrainY, 20, 6, 301);
  const ssRfMetrics = evaluateRegression(
    ssPairTestY,
    ssPairTestX.map((row) => mean(ssRfTrees.map((t) => predictTree(t, row))))
  );

  // SpendSmart K-Means spending clusters
  const ssClusterFeatures = ['total_monthly_expenses', 'discretionary_spending', 'savings_rate', 'monthly_income'];
  const ssKmeans = runKMeans(
    records.map((r) => [
      r.total_monthly_expenses,
      r.discretionary_spending,
      r.savings_rate,
      r.monthly_income,
    ]),
    4,
    302
  );
  const ssClusterMeta = ssKmeans.rawCentroids
    .map((centroid, idx) => ({
      clusterId: idx,
      count: ssKmeans.clusterCounts[idx],
      avgExpenses: centroid[0],
      avgDiscretionary: centroid[1],
      avgSavingsRate: round(centroid[2] * 100, 1),
      avgIncome: centroid[3],
      stdCentroid: ssKmeans.centroids[idx],
    }))
    .sort((a, b) => a.avgExpenses - b.avgExpenses);
  const ssLabels = ['Frugal Essentials', 'Balanced Household', 'Lifestyle Active', 'High-Outflow Tier'];
  const ssClustersLabeled = ssClusterMeta.map((c, idx) => ({
    ...c,
    label: ssLabels[idx],
  }));

  // =========================================================================
  // SERVICE 4: LoanPredict AI (Target: loan_approval_status & loan_risk_category)
  // LEAKAGE-FREE Features ONLY: age, monthly_income, credit_score, dependents,
  //   loan_emi, emi_to_income, emp_self_employed, emp_business
  // EXCLUDED: customer_id, name, loan_risk_score, loan_risk_category
  // =========================================================================
  const lpFeatures = [
    'age',
    'monthly_income',
    'credit_score',
    'dependents',
    'loan_emi',
    'emi_to_income',
    'emp_self_employed',
    'emp_business',
  ];
  const extractLp = (r: RawRecord) => [
    r.age,
    r.monthly_income,
    r.credit_score,
    r.dependents,
    r.loan_emi,
    r.emi_to_income,
    ...encodeEmployment(r.employment_type),
  ];

  const lpXTrain = groupTrain.map(extractLp);
  const lpYTrain = groupTrain.map((r) => r.loan_approval_status);
  const lpXTest = groupTest.map(extractLp);
  const lpYTest = groupTest.map((r) => r.loan_approval_status);

  const lpLogistic = trainLogisticRegression(lpXTrain, lpYTrain, lpFeatures, {
    balanced: false,
    lr: 0.18,
    epochs: 900,
  });
  lpLogistic.threshold = findBestF1Threshold(lpYTrain, predictLogistic(lpLogistic, lpXTrain));
  const lpLrMetrics = evaluateBinary(lpYTest, predictLogistic(lpLogistic, lpXTest), lpLogistic.threshold);

  const lpRfTrees = trainRandomForestClassifier(lpXTrain, lpYTrain, 30, 6, false, 401);
  const lpRfTh = findBestF1Threshold(lpYTrain, predictRandomForest(lpRfTrees, lpXTrain));
  const lpRfMetrics = evaluateBinary(lpYTest, predictRandomForest(lpRfTrees, lpXTest), lpRfTh);

  const lpGbt = trainGradientBoostedClassifier(lpXTrain, lpYTrain, 40, 0.12, 3, 402);
  const lpGbtTh = findBestF1Threshold(lpYTrain, predictGbt(lpGbt, lpXTrain));
  const lpGbtMetrics = evaluateBinary(lpYTest, predictGbt(lpGbt, lpXTest), lpGbtTh);

  // Multiclass loan_risk_category (Low Risk, Medium Risk, High Risk) via One-vs-Rest Logistic Regression (leakage-free!)
  const riskClasses = ['Low Risk', 'Medium Risk', 'High Risk'];
  const ovrModels = riskClasses.map((cls) =>
    trainLogisticRegression(
      lpXTrain,
      groupTrain.map((r) => (r.loan_risk_category === cls ? 1 : 0)),
      lpFeatures,
      { balanced: true, lr: 0.15, epochs: 700 }
    )
  );
  const ovrProbs = ovrModels.map((m) => predictLogistic(m, lpXTest));
  let multiCorrect = 0;
  const perClassF1: Record<string, number> = {};
  const predsRisk = groupTest.map((_, i) => {
    let bestC = 0;
    let bestP = -1;
    for (let c = 0; c < riskClasses.length; c++) {
      if (ovrProbs[c][i] > bestP) {
        bestP = ovrProbs[c][i];
        bestC = c;
      }
    }
    if (riskClasses[bestC] === groupTest[i].loan_risk_category) multiCorrect++;
    return riskClasses[bestC];
  });
  for (const cls of riskClasses) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (let i = 0; i < groupTest.length; i++) {
      const actual = groupTest[i].loan_risk_category === cls;
      const pred = predsRisk[i] === cls;
      if (actual && pred) tp++;
      else if (!actual && pred) fp++;
      else if (actual && !pred) fn++;
    }
    const prec = tp / Math.max(1, tp + fp);
    const rec = tp / Math.max(1, tp + fn);
    perClassF1[cls] = round(prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0, 4);
  }
  const loanRiskMulticlassMetrics = {
    accuracy: round(multiCorrect / Math.max(1, groupTest.length), 4),
    macroF1: round(mean(Object.values(perClassF1)), 4),
    perClassF1,
  };

  // =========================================================================
  // SERVICE 5: Financial Crisis AI (Target: financial_crisis_flag)
  // Features: monthly_income, monthly_savings, account_balance, total_monthly_expenses,
  //           loan_emi, emi_to_income, savings_rate, balance_to_income
  // =========================================================================
  const fcFeatures = [
    'monthly_income',
    'monthly_savings',
    'account_balance',
    'total_monthly_expenses',
    'loan_emi',
    'emi_to_income',
    'savings_rate',
    'balance_to_income',
  ];
  const extractFc = (r: RawRecord) => [
    r.monthly_income,
    r.monthly_savings,
    r.account_balance,
    r.total_monthly_expenses,
    r.loan_emi,
    r.emi_to_income,
    r.savings_rate,
    r.balance_to_income,
  ];

  const fcXTrain = groupTrain.map(extractFc);
  const fcYTrain = groupTrain.map((r) => r.financial_crisis_flag);
  const fcXTest = groupTest.map(extractFc);
  const fcYTest = groupTest.map((r) => r.financial_crisis_flag);

  const fcLogistic = trainLogisticRegression(fcXTrain, fcYTrain, fcFeatures, {
    balanced: true,
    lr: 0.16,
    epochs: 900,
  });
  fcLogistic.threshold = findBestF1Threshold(fcYTrain, predictLogistic(fcLogistic, fcXTrain));
  const fcLrMetrics = evaluateBinary(fcYTest, predictLogistic(fcLogistic, fcXTest), fcLogistic.threshold);

  const fcRfTrees = trainRandomForestClassifier(fcXTrain, fcYTrain, 30, 5, true, 501);
  const fcRfTh = findBestF1Threshold(fcYTrain, predictRandomForest(fcRfTrees, fcXTrain));
  const fcRfMetrics = evaluateBinary(fcYTest, predictRandomForest(fcRfTrees, fcXTest), fcRfTh);

  const fcGbt = trainGradientBoostedClassifier(fcXTrain, fcYTrain, 35, 0.12, 3, 502);
  const fcGbtTh = findBestF1Threshold(fcYTrain, predictGbt(fcGbt, fcXTrain));
  const fcGbtMetrics = evaluateBinary(fcYTest, predictGbt(fcGbt, fcXTest), fcGbtTh);

  // =========================================================================
  // Compile Data Quality & Leakage Report
  // =========================================================================
  const dataQualityReport = {
    datasetName: 'Financial_AI_Final_Dataset_300_People.csv',
    environmentLabel: 'Development Dataset (2021–2026)',
    generatedAt: new Date().toISOString(),
    structure: {
      totalRows: records.length,
      uniqueCustomers: uniqueCustomers.size,
      recordsPerCustomerMin: Math.min(...perCustCounts),
      recordsPerCustomerMax: Math.max(...perCustCounts),
      columnCount: header.length,
      yearsCovered: years,
      renamedTimeColumn: { from: 'month', to: 'year' },
    },
    integrityChecks: {
      missingValues: missingCellCount,
      exactDuplicateRows,
      customerYearCompositeDuplicates: compositeKeyDuplicates,
      piiExcludedFromTraining: ['customer_id', 'name'],
      rawDatasetUntouched: true,
    },
    numericRanges,
    outlierSummaryIqr: outlierSummary,
    calculationConsistency: {
      expenseSumVsTotalExpenses: {
        meanAbsDiffInr: round(mean(expenseDiffs), 4),
        maxAbsDiffInr: round(Math.max(...expenseDiffs), 4),
        status: Math.max(...expenseDiffs) < 1 ? 'Exact Match' : 'Variance Detected',
      },
      discretionaryVsEntertainment: {
        exactMatchCount: discretionaryMatchesEntertainment,
        totalRows: records.length,
        note: 'discretionary_spending equals entertainment across all 1,800 records; avoid double-counting in feature vectors.',
      },
      ratioDenominatorAudit: {
        meanEmiRatioDiffFromBaseIncome: round(mean(emiRatioDiffs), 4),
        meanSavingsRateDiffFromBaseIncome: round(mean(savingsRateDiffs), 4),
        finding:
          'emi_to_income, savings_rate, and balance_to_income reflect year-varying effective income, whereas monthly_income stores customer baseline income. Models use both raw amounts and precomputed ratios carefully without fabricating retroactive income.',
      },
    },
    classDistributions: {
      fraud_flag: {
        counts: fraudCounts,
        positiveRatePct: round(((fraudCounts['1'] ?? 0) / records.length) * 100, 2),
        imbalanced: (fraudCounts['1'] ?? 0) / records.length < 0.25,
      },
      financial_crisis_flag: {
        counts: crisisCounts,
        positiveRatePct: round(((crisisCounts['1'] ?? 0) / records.length) * 100, 2),
        imbalanced: (crisisCounts['1'] ?? 0) / records.length < 0.25,
      },
      loan_approval_status: {
        counts: loanApprovalCounts,
        approvalRatePct: round(((loanApprovalCounts['1'] ?? 0) / records.length) * 100, 2),
      },
      loan_risk_category: loanRiskCategoryCounts,
      financial_ai_customer_segment: segmentCounts,
      employment_type: employmentCounts,
    },
    targetLeakageAudit: {
      loanRiskScoreVsLoanApprovalCorr: round(corrRiskScoreVsApproval, 4),
      creditScoreVsLoanApprovalCorr: round(corrCreditScoreVsApproval, 4),
      emiToIncomeVsLoanApprovalCorr: round(corrEmiRatioVsApproval, 4),
      mitigation:
        'loan_risk_score and loan_risk_category exhibit strong post-decision coupling with loan_approval_status and are strictly excluded from all LoanPredict AI predictive feature sets. Only applicant-time features (age, employment_type, monthly_income, credit_score, dependents, loan_emi, emi_to_income) are used.',
    },
    splitStrategy: {
      customerGrouped: {
        method: 'GroupShuffleSplit by customer_id (80/20)',
        trainCustomers: uniqueCustomers.size - testCustomerSet.size,
        testCustomers: testCustomerSet.size,
        trainRows: groupTrain.length,
        testRows: groupTest.length,
        preventsCustomerLeakage: true,
      },
      chronological: {
        method: 'Temporal Holdout (2021–2024 Train / 2025–2026 Test)',
        trainYears: [2021, 2022, 2023, 2024],
        testYears: [2025, 2026],
        trainRows: chronoTrain.length,
        testRows: chronoTest.length,
      },
    },
  };

  // =========================================================================
  // Compile Trained Models Artifact for Runtime AI Services
  // =========================================================================
  const trainedModels = {
    metadata: {
      datasetName: 'Financial_AI_Final_Dataset_300_People.csv',
      totalRecords: records.length,
      uniqueCustomers: uniqueCustomers.size,
      years: years,
      trainedAt: new Date().toISOString(),
      splitNote:
        'Classification models evaluated on unseen 60-customer grouped holdout (360 rows); regression/forecasting models evaluated on chronological 2025–2026 holdout (600 rows).',
    },
    finguard: {
      target: 'fraud_flag',
      features: fgFeatures,
      positiveRatePct: dataQualityReport.classDistributions.fraud_flag.positiveRatePct,
      limitationDisclosure:
        'Customer-period fraud risk model trained on customer-year aggregates (1,800 records). Full transaction-level fraud detection requires individual transaction event feeds.',
      logisticModel: fgLogistic,
      metrics: {
        logisticRegression: fgLrMetrics,
        randomForest: fgRfMetrics,
        xgboost: fgGbtMetrics,
      },
    },
    wealthwise: {
      target: 'account_balance',
      features: wwFeatures,
      limitationDisclosure:
        'Development dataset captures income, savings, and account balances without individual asset holdings or market return histories. Investment portfolio tracking remains an extensible user module.',
      linearModel: wwLinReg,
      regressionMetrics: {
        linearRegression: wwLinMetrics,
        randomForestRegression: wwRfMetrics,
      },
      segmentation: {
        features: wwClusterFeatures,
        k: wwKmeans.k,
        silhouetteScore: wwKmeans.silhouetteScore,
        scaler: wwKmeans.scaler,
        clusters: wwClustersLabeled,
      },
    },
    spendsmart: {
      target: 'next_year_total_monthly_expenses',
      features: ssFeatures,
      linearForecastModel: ssLinReg,
      forecastMetrics: {
        linearRegression: ssLinMetrics,
        randomForestRegression: ssRfMetrics,
      },
      segmentation: {
        features: ssClusterFeatures,
        k: ssKmeans.k,
        silhouetteScore: ssKmeans.silhouetteScore,
        scaler: ssKmeans.scaler,
        clusters: ssClustersLabeled,
      },
    },
    loanpredict: {
      target: 'loan_approval_status',
      features: lpFeatures,
      excludedLeakageColumns: ['loan_risk_score', 'loan_risk_category', 'customer_id', 'name'],
      limitationDisclosure:
        'Leakage-free credit readiness classifier evaluated on unseen customers. Advisory decision support only—final underwriting requires regulated human review.',
      logisticModel: lpLogistic,
      metrics: {
        logisticRegression: lpLrMetrics,
        randomForest: lpRfMetrics,
        xgboost: lpGbtMetrics,
      },
      riskCategoryMulticlass: loanRiskMulticlassMetrics,
    },
    crisis: {
      target: 'financial_crisis_flag',
      features: fcFeatures,
      positiveRatePct: dataQualityReport.classDistributions.financial_crisis_flag.positiveRatePct,
      limitationDisclosure:
        'Class-weighted distress classifier calibrated on customer-grouped holdout data. Early warning indicator only; not formal solvency or bankruptcy certification.',
      logisticModel: fcLogistic,
      metrics: {
        logisticRegression: fcLrMetrics,
        randomForest: fcRfMetrics,
        xgboost: fcGbtMetrics,
      },
    },
  };

  fs.mkdirSync(path.dirname(QUALITY_REPORT_PATH), { recursive: true });
  fs.writeFileSync(QUALITY_REPORT_PATH, JSON.stringify(dataQualityReport, null, 2), 'utf-8');

  fs.mkdirSync(path.dirname(TRAINED_MODELS_PATH), { recursive: true });
  fs.writeFileSync(TRAINED_MODELS_PATH, JSON.stringify(trainedModels, null, 2), 'utf-8');

  console.log('=== BharatFin Real Dataset Preprocessing & ML Training Complete ===');
  console.log(`Rows: ${records.length} | Unique Customers: ${uniqueCustomers.size} | Years: ${years.join(', ')}`);
  console.log(`Missing cells: ${missingCellCount} | Exact dupes: ${exactDuplicateRows}`);
  console.log(`Fraud rate: ${dataQualityReport.classDistributions.fraud_flag.positiveRatePct}% | Crisis rate: ${dataQualityReport.classDistributions.financial_crisis_flag.positiveRatePct}% | Loan approval: ${dataQualityReport.classDistributions.loan_approval_status.approvalRatePct}%`);
  console.log(`Leakage check corr(loan_risk_score, loan_approval_status) = ${round(corrRiskScoreVsApproval, 4)}`);
  console.log('FinGuard (ROC-AUC):', {
    LR: fgLrMetrics.rocAuc,
    RF: fgRfMetrics.rocAuc,
    GBT: fgGbtMetrics.rocAuc,
  });
  console.log('LoanPredict Leakage-Free (ROC-AUC / F1):', {
    LR: `${lpLrMetrics.rocAuc} / ${lpLrMetrics.f1}`,
    RF: `${lpRfMetrics.rocAuc} / ${lpRfMetrics.f1}`,
    GBT: `${lpGbtMetrics.rocAuc} / ${lpGbtMetrics.f1}`,
  });
  console.log('Crisis AI (ROC-AUC / PR-AUC / F1):', {
    LR: `${fcLrMetrics.rocAuc} / ${fcLrMetrics.prAuc} / ${fcLrMetrics.f1}`,
    RF: `${fcRfMetrics.rocAuc} / ${fcRfMetrics.prAuc} / ${fcRfMetrics.f1}`,
    GBT: `${fcGbtMetrics.rocAuc} / ${fcGbtMetrics.prAuc} / ${fcGbtMetrics.f1}`,
  });
  console.log('WealthWise K-Means Silhouette:', wwKmeans.silhouetteScore, '| SpendSmart Forecast R2:', ssLinMetrics.r2);
}

main();
