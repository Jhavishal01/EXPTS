const mongoose = require('mongoose');
const logger = require('./logger');

let supportsTransactions = null;

async function detectTransactionSupport() {
  try {
    const admin = mongoose.connection.db.admin();
    const info = await admin.command({ hello: 1 });
    supportsTransactions = Boolean(info.setName || info.msg === 'isdbgrid');
  } catch (err) {
    supportsTransactions = false;
  }
  return supportsTransactions;
}

async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is not configured. Please set MONGODB_URI in your .env file.');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    autoIndex: true
  });

  await detectTransactionSupport();
  logger.info('MongoDB connected', {
    host: mongoose.connection.host,
    db: mongoose.connection.name,
    transactionsSupported: supportsTransactions
  });

  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
  supportsTransactions = null;
}

async function runInTransaction(work) {
  if (supportsTransactions === null && mongoose.connection.readyState === 1) {
    await detectTransactionSupport();
  }

  if (supportsTransactions) {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  }

  // Fallback for standalone local MongoDB without replica set (not recommended for production).
  logger.warn('Running multi-document operation without MongoDB transaction (standalone instance detected). Use MongoDB Atlas or a replica set in production.');
  return work(null);
}

function isTransactionSupported() {
  return Boolean(supportsTransactions);
}

module.exports = {
  connectDB,
  disconnectDB,
  runInTransaction,
  detectTransactionSupport,
  isTransactionSupported
};
