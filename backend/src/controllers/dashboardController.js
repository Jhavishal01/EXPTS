const { getDateRange } = require('../services/dateService');
const { getDashboardData } = require('../services/analyticsService');
const { SUPPORTED_CURRENCIES } = require('../utils/money');
const { sendSuccess, asyncHandler } = require('../utils/response');

const getDashboard = asyncHandler(async (req, res) => {
  const { range: preset = 'this_month', startDate, endDate, currency: reqCurrency } = req.query;
  const currency = SUPPORTED_CURRENCIES.includes(reqCurrency) ? reqCurrency : req.user.currency || 'INR';
  const dateRange = getDateRange(preset, startDate, endDate);

  const data = await getDashboardData(req.userId, dateRange, currency);
  return sendSuccess(res, data);
});

module.exports = {
  getDashboard
};
