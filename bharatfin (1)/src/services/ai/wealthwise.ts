import trainedModels from '../../data/trainedModels.json' with { type: 'json' };
import type { InvestmentHolding, WealthForecastResult } from '../../types/bharatfin.ts';

export interface WealthSimulationInput {
  holdings: InvestmentHolding[];
  years: number;
  extraMonthlySip: number;
  riskPreference: 'conservative' | 'moderate' | 'aggressive';
  monthlyIncome?: number;
  monthlySavings?: number;
}

const TARGET_ALLOCATION: Record<string, Record<string, number>> = {
  conservative: {
    'Fixed Income & PPF': 45,
    'Gold & SGB': 20,
    'Equity Mutual Funds': 25,
    'Direct Equity': 10,
  },
  moderate: {
    'Equity Mutual Funds': 45,
    'Fixed Income & PPF': 25,
    'Direct Equity': 18,
    'Gold & SGB': 12,
  },
  aggressive: {
    'Equity Mutual Funds': 50,
    'Direct Equity': 30,
    'Gold & SGB': 10,
    'Fixed Income & PPF': 10,
  },
};

const CATEGORY_VOLATILITY: Record<string, number> = {
  'Direct Equity': 0.21,
  'Equity Mutual Funds': 0.155,
  'Gold & SGB': 0.11,
  'Fixed Income & PPF': 0.025,
};

function assignWealthCluster(monthlyIncome: number, monthlySavings: number, accountBalance: number) {
  const seg = trainedModels.wealthwise.segmentation;
  const savingsRate = monthlyIncome > 0 ? Math.min(0.8, Math.max(0, monthlySavings / monthlyIncome)) : 0.2;
  const raw = [monthlyIncome, monthlySavings, accountBalance, savingsRate];
  const stdVec = raw.map((v, idx) => (v - seg.scaler.means[idx]) / (seg.scaler.stds[idx] || 1));

  let best = seg.clusters[0];
  let bestDist = Infinity;
  for (const cluster of seg.clusters) {
    let dist = 0;
    for (let j = 0; j < stdVec.length; j++) {
      dist += (stdVec[j] - cluster.stdCentroid[j]) ** 2;
    }
    if (dist < bestDist) {
      bestDist = dist;
      best = cluster;
    }
  }
  return {
    label: best.label,
    silhouetteScore: seg.silhouetteScore,
    datasetAvgBalance: Math.round(best.avgBalance),
    datasetAvgSavingsRate: best.avgSavingsRate,
    limitationNote: trainedModels.wealthwise.limitationDisclosure,
  };
}

// Deterministic PRNG (Mulberry32) so Monte Carlo percentiles are reproducible and smooth
function mulberry32(seed: number) {
  let t = seed;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number): number {
  const u1 = Math.max(1e-7, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function runWealthWiseAnalysis(input: WealthSimulationInput): WealthForecastResult {
  const years = Math.max(1, Math.min(30, Math.round(input.years || 10)));
  const holdings = input.holdings;

  const totalInvested = holdings.reduce((s, h) => s + h.investedAmount, 0);
  const totalCurrentValue = holdings.reduce((s, h) => s + h.currentValue, 0);
  const totalGain = totalCurrentValue - totalInvested;
  const totalGainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

  const baseSip = holdings.reduce((s, h) => s + h.monthlySip, 0) + Math.max(0, input.extraMonthlySip);

  // Allocation aggregation
  const catMap = new Map<string, number>();
  holdings.forEach((h) => {
    catMap.set(h.assetCategory, (catMap.get(h.assetCategory) ?? 0) + h.currentValue);
  });

  const targetMap = TARGET_ALLOCATION[input.riskPreference] ?? TARGET_ALLOCATION.moderate;
  const categories = Array.from(new Set([...catMap.keys(), ...Object.keys(targetMap)]));

  const allocation = categories
    .map((category) => {
      const value = catMap.get(category) ?? 0;
      const percentage = totalCurrentValue > 0 ? (value / totalCurrentValue) * 100 : 0;
      return {
        category,
        value: Math.round(value),
        percentage: Number(percentage.toFixed(1)),
        targetPct: targetMap[category] ?? 0,
      };
    })
    .filter((a) => a.value > 0 || a.targetPct > 0)
    .sort((a, b) => b.value - a.value);

  // Diversification score via normalized Herfindahl-Hirschman Index (HHI)
  const hhi = allocation.reduce((sum, a) => sum + Math.pow(a.percentage / 100, 2), 0);
  const diversificationScore =
    totalCurrentValue > 0 ? Math.round(Math.max(15, Math.min(98, (1 - hhi) * 128))) : 0;

  let weightedReturn = 0.112;
  let weightedVol = 0.13;
  if (totalCurrentValue > 0) {
    weightedReturn =
      holdings.reduce((s, h) => s + (h.annualReturnPct / 100) * h.currentValue, 0) /
      totalCurrentValue;
    weightedVol =
      holdings.reduce(
        (s, h) => s + (CATEGORY_VOLATILITY[h.assetCategory] ?? 0.14) * h.currentValue,
        0
      ) / totalCurrentValue;
  }

  if (input.riskPreference === 'conservative') {
    weightedReturn = Math.min(weightedReturn, 0.095);
    weightedVol = Math.min(weightedVol, 0.095);
  } else if (input.riskPreference === 'aggressive') {
    weightedReturn = Math.max(weightedReturn, 0.132);
    weightedVol = Math.max(weightedVol, 0.165);
  }

  const indianRiskFreeRate = 0.068;
  const sharpeEstimate = Number(
    ((weightedReturn - indianRiskFreeRate) / Math.max(0.03, weightedVol)).toFixed(2)
  );

  const numPaths = 250;
  const rand = mulberry32(20261209 + years * 31 + Math.round(baseSip));
  const pathsByYear: number[][] = Array.from({ length: years + 1 }, () => []);

  for (let p = 0; p < numPaths; p++) {
    let val = Math.max(totalCurrentValue, 100000);
    pathsByYear[0].push(val);
    for (let y = 1; y <= years; y++) {
      const z = gaussian(rand);
      const annualGrowth = Math.exp(
        weightedReturn - 0.5 * weightedVol * weightedVol + weightedVol * z
      );
      val = val * annualGrowth + baseSip * 12 * (0.5 + 0.5 * annualGrowth);
      pathsByYear[y].push(Math.max(0, val));
    }
  }

  const currentYear = new Date().getFullYear();
  const scenarios = pathsByYear.map((vals, idx) => {
    const sorted = [...vals].sort((a, b) => a - b);
    const p10 = sorted[Math.floor(numPaths * 0.12)] ?? 0;
    const p50 = sorted[Math.floor(numPaths * 0.5)] ?? 0;
    const p90 = sorted[Math.floor(numPaths * 0.88)] ?? 0;
    return {
      year: currentYear + idx,
      investedCapital: Math.round(Math.max(totalCurrentValue, 100000) + baseSip * 12 * idx),
      conservative: Math.round(p10),
      median: Math.round(p50),
      optimistic: Math.round(p90),
    };
  });

  const datasetWealthSegment = assignWealthCluster(
    input.monthlyIncome ?? Math.max(45000, baseSip * 3.5),
    input.monthlySavings ?? Math.max(10000, baseSip),
    Math.max(totalCurrentValue, 150000)
  );

  const insights: string[] = [];
  const equityShare =
    (allocation.find((a) => a.category === 'Equity Mutual Funds')?.percentage ?? 0) +
    (allocation.find((a) => a.category === 'Direct Equity')?.percentage ?? 0);
  const fixedShare = allocation.find((a) => a.category === 'Fixed Income & PPF')?.percentage ?? 0;

  insights.push(
    `Dataset Wealth Tier (K-Means, Silhouette ${datasetWealthSegment.silhouetteScore}): ${datasetWealthSegment.label} — cohort average balance ₹${datasetWealthSegment.datasetAvgBalance.toLocaleString('en-IN')} (${datasetWealthSegment.datasetAvgSavingsRate}% savings rate).`
  );

  if (equityShare > 75 && input.riskPreference !== 'aggressive') {
    insights.push(
      `Equity exposure is ${equityShare.toFixed(1)}%, which exceeds your ${input.riskPreference} target band. Consider routing incremental SIPs toward PPF or Sovereign Gold Bonds.`
    );
  } else {
    insights.push(
      `Your ${equityShare.toFixed(1)}% equity and ${fixedShare.toFixed(1)}% fixed-income mix maintains a diversification score of ${diversificationScore}/100.`
    );
  }

  const finalMedian = scenarios[scenarios.length - 1]?.median ?? 0;
  insights.push(
    `At ₹${Math.round(baseSip).toLocaleString('en-IN')}/month combined SIP, the Monte Carlo median (P50) projection reaches ₹${finalMedian.toLocaleString('en-IN')} over ${years} years.`
  );

  return {
    totalInvested: Math.round(totalInvested),
    totalCurrentValue: Math.round(totalCurrentValue),
    totalGain: Math.round(totalGain),
    totalGainPct: Number(totalGainPct.toFixed(2)),
    diversificationScore,
    sharpeEstimate,
    allocation,
    scenarios,
    insights,
    datasetWealthSegment,
    plainEnglishSummary: `Your portfolio sits in the '${datasetWealthSegment.label}' tier with a ${diversificationScore}/100 balance score. Keeping ₹${Math.round(baseSip).toLocaleString('en-IN')}/month invested projects a typical ${years}-year corpus of ₹${finalMedian.toLocaleString('en-IN')}.`,
    disclaimer:
      'Primary development dataset models income, savings, and account balances only (no historical asset returns). Portfolio Monte Carlo bands are illustrative user-module simulations, not guaranteed returns.',
  };
}

