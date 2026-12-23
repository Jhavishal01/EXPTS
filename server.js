const http = require('http');
const app = require('./backend/src/app');
const { config, validateRuntimeConfig } = require('./backend/src/config/env');
const { connectDB, disconnectDB } = require('./backend/src/config/db');
const logger = require('./backend/src/config/logger');
const { startReminderJob, stopReminderJob } = require('./backend/src/jobs/reminderJob');

let server = null;

async function bootstrap() {
  const missing = validateRuntimeConfig();
  if (missing.length > 0) {
    logger.error('Missing required environment configuration. Server cannot start.', { missing });
    console.error('\nConfiguration Required:');
    console.error('Copy .env.example to .env and configure the following variables:');
    for (const item of missing) {
      console.error(`  - ${item}`);
    }
    console.error('\nExample command to generate JWT_SECRET:');
    console.error('  node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"\n');
    process.exit(1);
  }

  try {
    await connectDB(config.mongoUri);
  } catch (err) {
    logger.error('Failed to connect to MongoDB', { error: err.message });
    console.error('\nDatabase connection failed. Verify MONGODB_URI and network access rules in MongoDB Atlas.\n');
    process.exit(1);
  }

  server = http.createServer(app);
  server.listen(config.port, () => {
    logger.info('Expense Tracker System server running', {
      url: config.appUrl,
      port: config.port,
      environment: config.nodeEnv,
      emailConfigured: config.isEmailConfigured,
      googleConfigured: config.isGoogleConfigured
    });
    startReminderJob();
  });
}

async function shutdown(signal) {
  logger.info(`Received ${signal}. Starting graceful shutdown...`);
  stopReminderJob();

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  try {
    await disconnectDB();
    logger.info('MongoDB disconnected cleanly');
  } catch (err) {
    logger.error('Error disconnecting MongoDB', { error: err.message });
  }

  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', { error: String(reason) });
});

bootstrap();
