const { config } = require('./env');

function formatEntry(level, message, meta) {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message
  };
  if (meta && Object.keys(meta).length > 0) {
    payload.meta = meta;
  }
  return config.isProduction ? JSON.stringify(payload) : `[${payload.timestamp}] ${level.toUpperCase()}: ${message}${meta ? ' ' + JSON.stringify(meta) : ''}`;
}

const logger = {
  info(message, meta) {
    if (!config.isTest) {
      console.log(formatEntry('info', message, meta));
    }
  },
  warn(message, meta) {
    if (!config.isTest) {
      console.warn(formatEntry('warn', message, meta));
    }
  },
  error(message, meta) {
    if (!config.isTest) {
      console.error(formatEntry('error', message, meta));
    }
  }
};

module.exports = logger;
