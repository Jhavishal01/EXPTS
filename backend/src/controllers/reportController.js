const Account = require('../models/Account');
const Transaction = require('../models/Transaction');
const { getDateRange } = require('../services/dateService');
const {
  getPeriodTotals,
  getCategoryBreakdown,
  getMonthlyBudgetPerformance
} = require('../services/analyticsService');
const { generateFinancialReportPdf } = require('../services/pdfService');
const { SUPPORTED_CURRENCIES } = require('../utils/money');
const { sendSuccess, asyncHandler } = require('../utils/response');

async function buildReportPayload(req) {
  const { range: preset = 'this_month', startDate, endDate, currency: reqCurrency } = req.query;
  const currency = SUPPORTED_CURRENCIES.includes(reqCurrency) ? reqCurrency : req.user.currency || 'INR';
  const dateRange = getDateRange(preset, startDate, endDate);
  const year = dateRange.end.getUTCFullYear();
  const month = dateRange.end.getUTCMonth() + 1;

  const [summary, accounts, categoryBreakdown, budgetPerformance, transactions] = await Promise.all([
    getPeriodTotals(req.userId, dateRange.start, dateRange.end, currency),
    Account.find({ userId: req.userId, isArchived: false }).sort({ name: 1 }).lean(),
    getCategoryBreakdown(req.userId, dateRange.start, dateRange.end, currency, 'expense'),
    getMonthlyBudgetPerformance(req.userId, year, month, currency),
    Transaction.find({
      userId: req.userId,
      currency,
      transactionDate: { $gte: dateRange.start, $lte: dateRange.end }
    })
      .sort({ transactionDate: -1 })
      .populate('categoryId', 'name color')
      .populate('accountId', 'name')
      .populate('destinationAccountId', 'name')
      .lean()
  ]);

  return {
    user: { name: req.user.name, email: req.user.email },
    range: dateRange,
    currency,
    summary,
    accounts,
    categoryBreakdown,
    budgetPerformance,
    transactions,
    generatedAt: new Date()
  };
}

const getReportSummary = asyncHandler(async (req, res) => {
  const payload = await buildReportPayload(req);
  return sendSuccess(res, {
    ...payload,
    transactionsCount: payload.transactions.length,
    transactions: payload.transactions.slice(0, 25)
  });
});

const downloadReportPdf = asyncHandler(async (req, res) => {
  const payload = await buildReportPayload(req);
  const pdfBuffer = await generateFinancialReportPdf(payload);
  const filename = `expense-report-${payload.range.preset}-${new Date().toISOString().slice(0, 10)}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Length', pdfBuffer.length);
  return res.status(200).send(pdfBuffer);
});

module.exports = {
  getReportSummary,
  downloadReportPdf
};
