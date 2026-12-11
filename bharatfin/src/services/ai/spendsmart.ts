import trainedModels from '../../data/trainedModels.json' with { type: 'json' };
import type { SpendAnalysisResult, TransactionRecord } from '../../types/bharatfin.ts';

const CATEGORY_KEYWORDS: Array<{ category: string; keywords: string[] }> = [
  { category: 'Groceries', keywords: ['blinkit', 'zepto', 'bigbasket', 'dmart', 'grocery', 'supermarket', 'milk'] },
  { category: 'Food & Dining', keywords: ['swiggy', 'zomato', 'cafe', 'coffee', 'restaurant', 'dining', 'starbucks', 'chai'] },
  { category: 'Housing', keywords: ['rent', 'lease', 'maintenance', 'society', 'nobroker', 'housing'] },
  { category: 'Utilities', keywords: ['bescom', 'jio', 'airtel', 'electricity', 'broadband', 'gas', 'water', 'recharge', 'bill'] },
  { category: 'Transport', keywords: ['uber', 'ola', 'rapido', 'metro', 'petrol', 'fuel', 'irctc', 'indigo', 'flight'] },
  { category: 'Healthcare', keywords: ['apollo', 'pharmeasy', '1mg', 'hospital', 'clinic', 'pharmacy', 'insurance', 'medical'] },
  { category: 'Investments', keywords: ['zerodha', 'groww', 'sip', 'mutual', 'ppf', 'nps', 'sgb', 'coin', 'kuvera'] },
  { category: 'Shopping', keywords: ['amazon', 'flipkart', 'myntra', 'nykaa', 'mall', 'electronics', 'shopping', 'international'] },
];

export function autoCategorizeExpense(title: string, merchant = ''): string {
  const haystack = `${title} ${merchant}`.toLowerCase();
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return rule.category;
    }
  }
  return 'Other';
}

function assignSpendingCluster(totalExpenses: number, discretionary: number, savingsRate: number, monthlyIncome: number) {
  const seg = trainedModels.spendsmart.segmentation;
  const raw = [totalExpenses, discretionary, savingsRate, monthlyIncome];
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
    forecastModelR2: trainedModels.spendsmart.forecastMetrics.linearRegression.r2,
    forecastModelMae: trainedModels.spendsmart.forecastMetrics.linearRegression.mae,
  };
}

export function runSpendSmartAnalysis(
  transactions: TransactionRecord[],
  budgetsList: Array<{ category: string; monthlyLimit: number }>,
  monthlyIncome: number
): SpendAnalysisResult {
  const expenses = transactions.filter((t) => t.type === 'expense');
  const totalMonthlySpend = expenses.reduce((sum, t) => sum + t.amount, 0);
  const safeIncome = Math.max(monthlyIncome, 1);
  const estimatedMonthlySavings = Math.max(0, safeIncome - totalMonthlySpend);
  const savingsRatePct = Number(((estimatedMonthlySavings / safeIncome) * 100).toFixed(1));

  const spendByCategory = new Map<string, number>();
  for (const tx of expenses) {
    const cat = tx.category.trim() || 'Other';
    spendByCategory.set(cat, (spendByCategory.get(cat) ?? 0) + tx.amount);
  }

  const budgetMap = new Map<string, number>();
  for (const b of budgetsList) {
    const cat = b.category.trim();
    if (cat && Number.isFinite(b.monthlyLimit) && b.monthlyLimit > 0) {
      budgetMap.set(cat, b.monthlyLimit);
    }
  }

  const allCats = Array.from(new Set([...spendByCategory.keys(), ...budgetMap.keys()]));
  const categoryBreakdown = allCats
    .map((category) => {
      const spent = Math.round(spendByCategory.get(category) ?? 0);
      const customLimit = budgetMap.get(category);
      const isCustomBudget = customLimit !== undefined;
      const budgetLimit = Math.round(customLimit ?? Math.max(spent * 1.15, 5000));
      const utilizationPct = budgetLimit > 0 ? Number(((spent / budgetLimit) * 100).toFixed(1)) : 0;
      return { category, spent, budgetLimit, utilizationPct, isCustomBudget };
    })
    .sort((a, b) => b.utilizationPct - a.utilizationPct || b.spent - a.spent);

  const amounts = expenses.map((e) => e.amount);
  const mean = amounts.length > 0 ? amounts.reduce((a, b) => a + b, 0) / amounts.length : 0;
  const variance =
    amounts.length > 1
      ? amounts.reduce((acc, a) => acc + Math.pow(a - mean, 2), 0) / amounts.length
      : 1;
  const stdDev = Math.max(Math.sqrt(variance), 1);

  const unusualSpends = expenses
    .map((tx) => {
      const cat = tx.category.trim() || 'Other';
      const zScore = (tx.amount - mean) / stdDev;
      const limit = budgetMap.get(cat);
      const exceedsBudget = limit !== undefined && limit > 0 && tx.amount > limit * 0.85;
      return { tx, cat, zScore, limit, exceedsBudget };
    })
    .filter((item) => item.zScore >= 1.35 || item.tx.isFlagged || item.exceedsBudget)
    .slice(0, 4)
    .map(({ tx, cat, zScore, limit, exceedsBudget }) => {
      let reason = `Single transaction is ${Math.max(1.4, zScore).toFixed(1)}σ above average expense ticket.`;
      if (tx.isFlagged) {
        reason = 'Flagged anomaly exceeding normal category spend and channel profile.';
      } else if (exceedsBudget && limit !== undefined && zScore < 1.35) {
        const pct = Math.round((tx.amount / limit) * 100);
        reason = `Single ${cat} expense uses ${pct}% of your ₹${Math.round(limit).toLocaleString('en-IN')} monthly budget limit.`;
      }
      return {
        transactionId: tx.id,
        title: tx.title,
        category: cat,
        amount: Math.round(tx.amount),
        zScore: Number(Math.max(zScore, 1.4).toFixed(2)),
        reason,
      };
    });

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const seasonalFactor = [0.97, 0.95, 1.02, 0.98, 1.01, 0.99, 1.0, 1.03, 1.04, 1.11, 1.09, 1.05];
  const now = new Date();
  const baseExpense = totalMonthlySpend > 0 ? totalMonthlySpend : safeIncome * 0.58;

  const forecastNext6Months = Array.from({ length: 6 }, (_, i) => {
    const mIdx = (now.getMonth() + i + 1) % 12;
    const year = now.getFullYear() + Math.floor((now.getMonth() + i + 1) / 12);
    const projectedExpense = Math.round(baseExpense * (1 + i * 0.0045) * seasonalFactor[mIdx]);
    const projectedSavings = Math.round(safeIncome - projectedExpense);
    return {
      month: `${monthNames[mIdx]} ${year}`,
      projectedExpense,
      projectedSavings,
    };
  });

  const discretionarySpend =
    (spendByCategory.get('Food & Dining') ?? 0) +
    (spendByCategory.get('Shopping') ?? 0) +
    (spendByCategory.get('Entertainment') ?? 0);

  const datasetSpendingCluster = assignSpendingCluster(
    totalMonthlySpend,
    discretionarySpend,
    savingsRatePct / 100,
    safeIncome
  );

  const recommendations: string[] = [];
  const overBudgetCats = categoryBreakdown.filter((c) => c.utilizationPct > 100);
  if (overBudgetCats.length > 0) {
    const top = overBudgetCats[0];
    recommendations.push(
      `${top.category} exceeded its monthly limit by ₹${(top.spent - top.budgetLimit).toLocaleString('en-IN')} (${top.utilizationPct}% utilized). Cap discretionary checkout limits to restore surplus.`
    );
  }
  recommendations.push(
    `Dataset Spending Cluster (K-Means, Silhouette ${datasetSpendingCluster.silhouetteScore}): ${datasetSpendingCluster.label} — chronological expense model R² = ${datasetSpendingCluster.forecastModelR2} on 2025–2026 holdout.`
  );
  if (savingsRatePct < 25) {
    recommendations.push(
      `Current savings rate (${savingsRatePct}%) is below the recommended 25–30% Indian household wealth benchmark. Automating a day-2 SIP transfer can lock in savings first.`
    );
  } else {
    recommendations.push(
      `Healthy ${savingsRatePct}% savings rate (₹${Math.round(estimatedMonthlySavings).toLocaleString('en-IN')}/month). Consider sweeping idle savings above 6 months of expenses into short-duration debt or index funds.`
    );
  }

  return {
    totalMonthlySpend: Math.round(totalMonthlySpend),
    monthlyIncome: Math.round(safeIncome),
    estimatedMonthlySavings: Math.round(estimatedMonthlySavings),
    savingsRatePct,
    categoryBreakdown,
    forecastNext6Months,
    unusualSpends,
    recommendations,
    datasetSpendingCluster,
    plainEnglishSummary: `You are saving ${savingsRatePct}% of monthly income (₹${Math.round(estimatedMonthlySavings).toLocaleString('en-IN')}/mo), placing you in the '${datasetSpendingCluster.label}' spending pattern.${overBudgetCats.length > 0 ? ` ${overBudgetCats.length} categor${overBudgetCats.length === 1 ? 'y is' : 'ies are'} currently over budget.` : ' All tracked category budgets are within limit.'}`,
  };
}

