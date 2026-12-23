const { getDateRange, getPreviousPeriod } = require('../services/dateService');
const {
  pctChange,
  getPeriodTotals,
  getCategoryBreakdown,
  getAccountSpendingBreakdown,
  getTrendSeries,
  getMonthlyBudgetPerformance
} = require('../services/analyticsService');
const { SUPPORTED_CURRENCIES } = require('../utils/money');
const { sendSuccess, asyncHandler } = require('../utils/response');

const getAnalytics = asyncHandler(async (req, res) => {
  const {
    range: preset = 'this_month',
    startDate,
    endDate,
    granularity = 'month',
    currency: reqCurrency
  } = req.query;

  const currency = SUPPORTED_CURRENCIES.includes(reqCurrency) ? reqCurrency : req.user.currency || 'INR';
  const validGranularity = ['day', 'week', 'month', 'year'].includes(granularity) ? granularity : 'month';
  const dateRange = getDateRange(preset, startDate, endDate);
  const prevRange = getPreviousPeriod(dateRange.start, dateRange.end);
  const daySpan = Math.max(1, Math.round((dateRange.end.getTime() - dateRange.start.getTime()) / (24 * 60 * 60 * 1000)) + 1);

  const budgetYear = dateRange.end.getUTCFullYear();
  const budgetMonth = dateRange.end.getUTCMonth() + 1;

  const [
    currentTotals,
    previousTotals,
    expenseByCategory,
    incomeByCategory,
    accountSpending,
    timeSeries,
    monthlyComparison,
    budgetVsActual
  ] = await Promise.all([
    getPeriodTotals(req.userId, dateRange.start, dateRange.end, currency),
    getPeriodTotals(req.userId, prevRange.start, prevRange.end, currency),
    getCategoryBreakdown(req.userId, dateRange.start, dateRange.end, currency, 'expense'),
    getCategoryBreakdown(req.userId, dateRange.start, dateRange.end, currency, 'income'),
    getAccountSpendingBreakdown(req.userId, dateRange.start, dateRange.end, currency),
    getTrendSeries(req.userId, dateRange.start, dateRange.end, currency, validGranularity),
    getTrendSeries(
      req.userId,
      new Date(Date.UTC(dateRange.end.getUTCFullYear(), dateRange.end.getUTCMonth() - 11, 1)),
      dateRange.end,
      currency,
      'month'
    ),
    getMonthlyBudgetPerformance(req.userId, budgetYear, budgetMonth, currency)
  ]);

  const highestCategory = expenseByCategory.length > 0 ? expenseByCategory[0] : null;
  const lowestCategory = expenseByCategory.length > 0 ? expenseByCategory[expenseByCategory.length - 1] : null;

  return sendSuccess(res, {
    currency,
    range: {
      preset: dateRange.preset,
      label: dateRange.label,
      start: dateRange.start,
      end: dateRange.end,
      daySpan
    },
    granularity: validGranularity,
    metrics: {
      incomeMinor: currentTotals.incomeMinor,
      expenseMinor: currentTotals.expenseMinor,
      netSavingsMinor: currentTotals.netSavingsMinor,
      savingsRatePercent: currentTotals.savingsRatePercent,
      averageDailySpendingMinor: Math.round(currentTotals.expenseMinor / daySpan),
      transactionCount: currentTotals.incomeCount + currentTotals.expenseCount,
      previous: {
        incomeMinor: previousTotals.incomeMinor,
        expenseMinor: previousTotals.expenseMinor,
        netSavingsMinor: previousTotals.netSavingsMinor
      },
      changePercent: {
        income: pctChange(currentTotals.incomeMinor, previousTotals.incomeMinor),
        expense: pctChange(currentTotals.expenseMinor, previousTotals.expenseMinor),
        netSavings: pctChange(currentTotals.netSavingsMinor, previousTotals.netSavingsMinor)
      },
      highestCategory,
      lowestCategory
    },
    series: {
      timeSeries,
      monthlyComparison,
      expenseByCategory,
      incomeByCategory,
      accountSpending,
      budgetVsActual: budgetVsActual.items
    }
  });
});

module.exports = {
  getAnalytics
};
