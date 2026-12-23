const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Account = require('../models/Account');
const Budget = require('../models/Budget');
const SavingsGoal = require('../models/SavingsGoal');
const Bill = require('../models/Bill');
const Category = require('../models/Category');
const { getPreviousPeriod, getMonthBounds } = require('./dateService');
const { computeBillStatus } = require('./billService');

function pctChange(current, previous) {
  if (!previous || previous === 0) {
    return current === 0 ? 0 : null;
  }
  return Number((((current - previous) / Math.abs(previous)) * 100).toFixed(1));
}

async function getAccountSummary(userId, primaryCurrency) {
  const accounts = await Account.find({ userId, isArchived: false }).sort({ createdAt: 1 }).lean();
  const currencies = [...new Set(accounts.map((a) => a.currency))];
  const mixedCurrencies = currencies.length > 1;

  // Group balances by currency so we never sum mixed currencies without FX conversion
  const balancesByCurrency = {};
  for (const acc of accounts) {
    const c = acc.currency;
    if (!balancesByCurrency[c]) {
      balancesByCurrency[c] = { assetsMinor: 0, liabilitiesMinor: 0, netWorthMinor: 0 };
    }
    if (acc.type === 'credit_card') {
      balancesByCurrency[c].liabilitiesMinor += acc.currentBalanceMinor;
      balancesByCurrency[c].netWorthMinor -= acc.currentBalanceMinor;
    } else {
      balancesByCurrency[c].assetsMinor += acc.currentBalanceMinor;
      balancesByCurrency[c].netWorthMinor += acc.currentBalanceMinor;
    }
  }

  const primary = balancesByCurrency[primaryCurrency] || {
    assetsMinor: 0,
    liabilitiesMinor: 0,
    netWorthMinor: 0
  };

  return {
    accounts: accounts.map((a) => ({
      ...a,
      isLiability: a.type === 'credit_card',
      netWorthContributionMinor: a.type === 'credit_card' ? -a.currentBalanceMinor : a.currentBalanceMinor
    })),
    mixedCurrencies,
    currencies,
    balancesByCurrency,
    primaryCurrency,
    totalBalanceMinor: primary.netWorthMinor,
    totalAssetsMinor: primary.assetsMinor,
    totalLiabilitiesMinor: primary.liabilitiesMinor
  };
}

async function getPeriodTotals(userId, start, end, currency) {
  const uid = new mongoose.Types.ObjectId(userId);
  const rows = await Transaction.aggregate([
    {
      $match: {
        userId: uid,
        currency,
        type: { $in: ['income', 'expense'] },
        transactionDate: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: '$type',
        totalMinor: { $sum: '$amountMinor' },
        count: { $sum: 1 }
      }
    }
  ]);

  let incomeMinor = 0;
  let expenseMinor = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const r of rows) {
    if (r._id === 'income') {
      incomeMinor = r.totalMinor;
      incomeCount = r.count;
    } else if (r._id === 'expense') {
      expenseMinor = r.totalMinor;
      expenseCount = r.count;
    }
  }

  const netSavingsMinor = incomeMinor - expenseMinor;
  const savingsRatePercent = incomeMinor > 0 ? Number(((netSavingsMinor / incomeMinor) * 100).toFixed(1)) : 0;

  return {
    incomeMinor,
    expenseMinor,
    netSavingsMinor,
    savingsRatePercent,
    incomeCount,
    expenseCount
  };
}

async function getCategoryBreakdown(userId, start, end, currency, type = 'expense') {
  const uid = new mongoose.Types.ObjectId(userId);
  const rows = await Transaction.aggregate([
    {
      $match: {
        userId: uid,
        currency,
        type,
        transactionDate: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: '$categoryId',
        totalMinor: { $sum: '$amountMinor' },
        count: { $sum: 1 }
      }
    },
    {
      $lookup: {
        from: 'categories',
        localField: '_id',
        foreignField: '_id',
        as: 'category'
      }
    },
    { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
    { $sort: { totalMinor: -1 } }
  ]);

  const grandTotal = rows.reduce((sum, r) => sum + r.totalMinor, 0);

  return rows.map((r) => ({
    categoryId: r._id,
    name: r.category?.name || 'Uncategorized',
    color: r.category?.color || '#64748b',
    icon: r.category?.icon || 'tag',
    bucket: r.category?.bucket || 'wants',
    totalMinor: r.totalMinor,
    count: r.count,
    percentage: grandTotal > 0 ? Number(((r.totalMinor / grandTotal) * 100).toFixed(1)) : 0
  }));
}

async function getAccountSpendingBreakdown(userId, start, end, currency) {
  const uid = new mongoose.Types.ObjectId(userId);
  return Transaction.aggregate([
    {
      $match: {
        userId: uid,
        currency,
        type: 'expense',
        transactionDate: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: '$accountId',
        totalMinor: { $sum: '$amountMinor' },
        count: { $sum: 1 }
      }
    },
    {
      $lookup: {
        from: 'accounts',
        localField: '_id',
        foreignField: '_id',
        as: 'account'
      }
    },
    { $unwind: { path: '$account', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        accountId: '$_id',
        name: { $ifNull: ['$account.name', 'Deleted Account'] },
        type: '$account.type',
        color: { $ifNull: ['$account.color', '#6366f1'] },
        totalMinor: 1,
        count: 1
      }
    },
    { $sort: { totalMinor: -1 } }
  ]);
}

async function getTrendSeries(userId, start, end, currency, granularity = 'month') {
  const uid = new mongoose.Types.ObjectId(userId);
  let dateFormat = '%Y-%m';
  if (granularity === 'day') dateFormat = '%Y-%m-%d';
  else if (granularity === 'week') dateFormat = '%G-W%V';
  else if (granularity === 'year') dateFormat = '%Y';

  const rows = await Transaction.aggregate([
    {
      $match: {
        userId: uid,
        currency,
        type: { $in: ['income', 'expense'] },
        transactionDate: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: {
          period: { $dateToString: { format: dateFormat, date: '$transactionDate' } },
          type: '$type'
        },
        totalMinor: { $sum: '$amountMinor' }
      }
    },
    { $sort: { '_id.period': 1 } }
  ]);

  const bucketMap = new Map();
  for (const r of rows) {
    const key = r._id.period;
    if (!bucketMap.has(key)) {
      bucketMap.set(key, { period: key, incomeMinor: 0, expenseMinor: 0, netSavingsMinor: 0 });
    }
    const entry = bucketMap.get(key);
    if (r._id.type === 'income') entry.incomeMinor = r.totalMinor;
    if (r._id.type === 'expense') entry.expenseMinor = r.totalMinor;
    entry.netSavingsMinor = entry.incomeMinor - entry.expenseMinor;
  }

  return Array.from(bucketMap.values()).sort((a, b) => a.period.localeCompare(b.period));
}

async function getMonthlyBudgetPerformance(userId, year, month, currency) {
  const uid = new mongoose.Types.ObjectId(userId);
  const { start, end } = getMonthBounds(year, month);

  const budgets = await Budget.find({ userId, year, month, currency })
    .populate('categoryId', 'name color icon bucket')
    .lean();

  if (budgets.length === 0) {
    return {
      year,
      month,
      currency,
      totalLimitMinor: 0,
      totalSpentMinor: 0,
      totalRemainingMinor: 0,
      utilizationPercent: 0,
      items: []
    };
  }

  const categoryIds = budgets.map((b) => b.categoryId?._id || b.categoryId);
  const spendAgg = await Transaction.aggregate([
    {
      $match: {
        userId: uid,
        currency,
        type: 'expense',
        categoryId: { $in: categoryIds },
        transactionDate: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: '$categoryId',
        spentMinor: { $sum: '$amountMinor' }
      }
    }
  ]);

  const spendMap = new Map(spendAgg.map((s) => [String(s._id), s.spentMinor]));

  let totalLimitMinor = 0;
  let totalSpentMinor = 0;

  const items = budgets.map((b) => {
    const catId = String(b.categoryId?._id || b.categoryId);
    const spentMinor = spendMap.get(catId) || 0;
    const remainingMinor = b.limitMinor - spentMinor;
    const utilizationPercent = Number(((spentMinor / b.limitMinor) * 100).toFixed(1));
    totalLimitMinor += b.limitMinor;
    totalSpentMinor += spentMinor;

    let status = 'ok';
    if (spentMinor > b.limitMinor) status = 'exceeded';
    else if (utilizationPercent >= (b.alertThresholdPercent || 80)) status = 'warning';

    return {
      _id: b._id,
      categoryId: catId,
      categoryName: b.categoryId?.name || 'Category',
      categoryColor: b.categoryId?.color || '#6366f1',
      categoryIcon: b.categoryId?.icon || 'tag',
      bucket: b.categoryId?.bucket || 'wants',
      month: b.month,
      year: b.year,
      limitMinor: b.limitMinor,
      spentMinor,
      remainingMinor,
      utilizationPercent,
      alertThresholdPercent: b.alertThresholdPercent,
      currency: b.currency,
      notes: b.notes || '',
      status
    };
  });

  const utilizationPercent = totalLimitMinor > 0 ? Number(((totalSpentMinor / totalLimitMinor) * 100).toFixed(1)) : 0;

  return {
    year,
    month,
    currency,
    totalLimitMinor,
    totalSpentMinor,
    totalRemainingMinor: totalLimitMinor - totalSpentMinor,
    utilizationPercent,
    items
  };
}

async function getBucketBreakdown503020(userId, start, end, currency, guide) {
  const breakdown = await getCategoryBreakdown(userId, start, end, currency, 'expense');
  const totals = await getPeriodTotals(userId, start, end, currency);

  let needsMinor = 0;
  let wantsMinor = 0;
  for (const item of breakdown) {
    if (item.bucket === 'needs') needsMinor += item.totalMinor;
    else wantsMinor += item.totalMinor;
  }

  const savingsMinor = Math.max(0, totals.incomeMinor - needsMinor - wantsMinor);
  const incomeMinor = totals.incomeMinor;

  const pct = (val) => (incomeMinor > 0 ? Number(((val / incomeMinor) * 100).toFixed(1)) : 0);

  return {
    incomeMinor,
    guide: {
      enabled: guide?.enabled !== false,
      needsPercent: guide?.needsPercent ?? 50,
      wantsPercent: guide?.wantsPercent ?? 30,
      savingsPercent: guide?.savingsPercent ?? 20
    },
    actual: {
      needsMinor,
      wantsMinor,
      savingsMinor,
      needsPercent: pct(needsMinor),
      wantsPercent: pct(wantsMinor),
      savingsPercent: pct(savingsMinor)
    },
    targets: {
      needsMinor: Math.round((incomeMinor * (guide?.needsPercent ?? 50)) / 100),
      wantsMinor: Math.round((incomeMinor * (guide?.wantsPercent ?? 30)) / 100),
      savingsMinor: Math.round((incomeMinor * (guide?.savingsPercent ?? 20)) / 100)
    }
  };
}

async function getDashboardData(userId, range, currency) {
  const now = new Date();
  const prevRange = getPreviousPeriod(range.start, range.end);
  const daySpan = Math.max(1, Math.round((range.end.getTime() - range.start.getTime()) / (24 * 60 * 60 * 1000)) + 1);
  const trendGranularity = daySpan <= 35 ? 'day' : 'month';

  const currentYear = range.end.getUTCFullYear();
  const currentMonth = range.end.getUTCMonth() + 1;

  const [
    accountSummary,
    currentTotals,
    previousTotals,
    categoryBreakdown,
    trendSeries,
    budgetPerf,
    recentTransactions,
    goals,
    bills,
    mixedTxnCurrencies
  ] = await Promise.all([
    getAccountSummary(userId, currency),
    getPeriodTotals(userId, range.start, range.end, currency),
    getPeriodTotals(userId, prevRange.start, prevRange.end, currency),
    getCategoryBreakdown(userId, range.start, range.end, currency, 'expense'),
    getTrendSeries(userId, range.start, range.end, currency, trendGranularity),
    getMonthlyBudgetPerformance(userId, currentYear, currentMonth, currency),
    Transaction.find({ userId })
      .sort({ transactionDate: -1, createdAt: -1 })
      .limit(8)
      .populate('categoryId', 'name color icon type')
      .populate('accountId', 'name type color')
      .populate('destinationAccountId', 'name type color')
      .lean(),
    SavingsGoal.find({ userId }).sort({ status: 1, targetDate: 1 }).limit(5).populate('linkedAccountId', 'name').lean(),
    Bill.find({ userId, isActive: true }).sort({ dueDate: 1 }).limit(6).populate('accountId', 'name').populate('categoryId', 'name color').lean(),
    Transaction.distinct('currency', { userId })
  ]);

  // 6-month trend for overview chart consistency
  const sixMonthsStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1, 0, 0, 0, 0));
  const sixMonthsEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  const monthlyTrend = await getTrendSeries(userId, sixMonthsStart, sixMonthsEnd, currency, 'month');

  const upcomingBills = bills.map((b) => ({
    ...b,
    ...computeBillStatus(b, now)
  }));

  const goalItems = goals.map((g) => {
    const remainingMinor = Math.max(0, g.targetAmountMinor - g.currentAmountMinor);
    const completionPercent = g.targetAmountMinor > 0
      ? Number(Math.min(100, (g.currentAmountMinor / g.targetAmountMinor) * 100).toFixed(1))
      : 0;
    return {
      ...g,
      remainingMinor,
      completionPercent
    };
  });

  const highestCategory = categoryBreakdown.length > 0 ? categoryBreakdown[0] : null;
  const averageDailySpendingMinor = Math.round(currentTotals.expenseMinor / daySpan);

  return {
    currency,
    range: {
      preset: range.preset,
      label: range.label,
      start: range.start,
      end: range.end
    },
    mixedCurrencies: accountSummary.mixedCurrencies || mixedTxnCurrencies.length > 1,
    availableCurrencies: [...new Set([...accountSummary.currencies, ...mixedTxnCurrencies])],
    summary: {
      totalBalanceMinor: accountSummary.totalBalanceMinor,
      totalAssetsMinor: accountSummary.totalAssetsMinor,
      totalLiabilitiesMinor: accountSummary.totalLiabilitiesMinor,
      incomeMinor: currentTotals.incomeMinor,
      expenseMinor: currentTotals.expenseMinor,
      netSavingsMinor: currentTotals.netSavingsMinor,
      savingsRatePercent: currentTotals.savingsRatePercent,
      budgetUtilizationPercent: budgetPerf.utilizationPercent,
      budgetTotalLimitMinor: budgetPerf.totalLimitMinor,
      budgetTotalSpentMinor: budgetPerf.totalSpentMinor,
      averageDailySpendingMinor,
      incomeChangePercent: pctChange(currentTotals.incomeMinor, previousTotals.incomeMinor),
      expenseChangePercent: pctChange(currentTotals.expenseMinor, previousTotals.expenseMinor),
      savingsChangePercent: pctChange(currentTotals.netSavingsMinor, previousTotals.netSavingsMinor)
    },
    charts: {
      trendGranularity,
      trendSeries,
      monthlyTrend,
      categoryBreakdown,
      accountDistribution: accountSummary.accounts
        .filter((a) => a.currency === currency && a.currentBalanceMinor !== 0)
        .map((a) => ({
          accountId: a._id,
          name: a.name,
          type: a.type,
          color: a.color,
          balanceMinor: a.currentBalanceMinor,
          isLiability: a.isLiability
        }))
    },
    highestCategory,
    recentTransactions,
    budgetPerformance: budgetPerf,
    upcomingBills,
    savingsGoals: goalItems,
    accountsCount: accountSummary.accounts.length,
    balancesByCurrency: accountSummary.balancesByCurrency
  };
}

module.exports = {
  pctChange,
  getAccountSummary,
  getPeriodTotals,
  getCategoryBreakdown,
  getAccountSpendingBreakdown,
  getTrendSeries,
  getMonthlyBudgetPerformance,
  getBucketBreakdown503020,
  getDashboardData
};
