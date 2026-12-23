const CURRENCY_META = {
  INR: { symbol: '₹', locale: 'en-IN', decimals: 2, label: 'Indian Rupee (INR)' },
  USD: { symbol: '$', locale: 'en-US', decimals: 2, label: 'US Dollar (USD)' },
  EUR: { symbol: '€', locale: 'de-DE', decimals: 2, label: 'Euro (EUR)' },
  GBP: { symbol: '£', locale: 'en-GB', decimals: 2, label: 'British Pound (GBP)' }
};

const SUPPORTED_CURRENCIES = Object.keys(CURRENCY_META);

/**
 * Convert a major currency amount (e.g. "1250.50" or 1250.5) into integer minor units (e.g. 125050 paise).
 * Uses string parsing to avoid IEEE-754 floating-point precision drift.
 */
function toMinorUnits(value, currency = 'INR', { allowNegative = false, allowZero = false } = {}) {
  if (value === null || value === undefined || value === '') {
    throw new Error('Amount is required');
  }

  const str = String(value).replace(/,/g, '').trim();
  const pattern = allowNegative ? /^-?\d+(\.\d+)?$/ : /^\d+(\.\d+)?$/;
  if (!pattern.test(str)) {
    throw new Error('Amount must be a valid numeric value');
  }

  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const decimals = meta.decimals;
  const isNeg = str.startsWith('-');
  const unsigned = isNeg ? str.slice(1) : str;
  const [intPart, fracPart = ''] = unsigned.split('.');

  if (fracPart.length > decimals) {
    throw new Error(`Amount cannot have more than ${decimals} decimal places for ${currency}`);
  }

  const paddedFrac = fracPart.padEnd(decimals, '0');
  const minor = Number(intPart) * Math.pow(10, decimals) + Number(paddedFrac || '0');
  const signed = isNeg ? -minor : minor;

  if (!Number.isSafeInteger(signed)) {
    throw new Error('Amount exceeds maximum supported precision');
  }
  if (!allowNegative && signed < 0) {
    throw new Error('Amount cannot be negative');
  }
  if (!allowZero && signed === 0) {
    throw new Error('Amount must be greater than zero');
  }

  return signed;
}

function toMajorUnits(minorUnits, currency = 'INR') {
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const factor = Math.pow(10, meta.decimals);
  return Number((Number(minorUnits || 0) / factor).toFixed(meta.decimals));
}

function formatMoney(minorUnits, currency = 'INR', { showDecimals = true } = {}) {
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const major = toMajorUnits(minorUnits, currency);
  const fractionDigits = showDecimals ? meta.decimals : 0;
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(major) ? 0 : fractionDigits,
    maximumFractionDigits: fractionDigits
  }).format(major);
}

function formatPdfMoney(minorUnits, currency = 'INR') {
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const major = toMajorUnits(minorUnits, currency);
  const formatted = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: Number.isInteger(major) ? 0 : meta.decimals,
    maximumFractionDigits: meta.decimals
  }).format(Math.abs(major));
  const prefix = minorUnits < 0 ? '-' : '';
  return `${prefix}${currency} ${formatted}`;
}

module.exports = {
  CURRENCY_META,
  SUPPORTED_CURRENCIES,
  toMinorUnits,
  toMajorUnits,
  formatMoney,
  formatPdfMoney
};
