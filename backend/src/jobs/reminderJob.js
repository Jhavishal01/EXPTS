const cron = require('node-cron');
const { config } = require('../config/env');
const logger = require('../config/logger');
const { scanBillReminders } = require('../services/billService');

let scheduledTask = null;

function startReminderJob() {
  if (!config.enableCronJobs) {
    logger.info('Background reminder cron job disabled by configuration');
    return null;
  }

  // Run daily at 08:00 in configured timezone (default Asia/Kolkata)
  scheduledTask = cron.schedule(
    '0 8 * * *',
    async () => {
      try {
        await scanBillReminders();
      } catch (err) {
        logger.error('Scheduled bill reminder job failed', { error: err.message });
      }
    },
    { timezone: config.timezone }
  );

  logger.info('Scheduled bill reminder cron job started', {
    schedule: '0 8 * * *',
    timezone: config.timezone
  });

  return scheduledTask;
}

function stopReminderJob() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

module.exports = {
  startReminderJob,
  stopReminderJob
};
