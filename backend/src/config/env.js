const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '..', '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

function parseBool(value, defaultValue = false) {
  if (value === undefined || value === null || value === '') return defaultValue;
  return String(value).toLowerCase() === 'true' || value === '1';
}

const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv,
  isProduction,
  isTest,
  appUrl: (process.env.APP_URL || 'http://localhost:5000').replace(/\/+$/, ''),
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  cookieSecure: parseBool(process.env.COOKIE_SECURE, isProduction),
  enableCronJobs: parseBool(process.env.ENABLE_CRON_JOBS, !isTest),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: parseBool(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@expensetracker.local'
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || ''
  }
};

config.isEmailConfigured = Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);
config.isGoogleConfigured = Boolean(config.google.clientId && config.google.clientSecret);

function validateRuntimeConfig() {
  const missing = [];
  if (!config.mongoUri) missing.push('MONGODB_URI');
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    missing.push('JWT_SECRET (minimum 32 characters)');
  }
  return missing;
}

module.exports = {
  config,
  validateRuntimeConfig
};
