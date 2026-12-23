const nodemailer = require('nodemailer');
const { config } = require('../config/env');
const logger = require('../config/logger');
const { escapeHtml } = require('../utils/escape');

let transporter = null;

function getTransporter() {
  if (!config.isEmailConfigured) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass
      }
    });
  }
  return transporter;
}

async function sendEmail({ to, subject, text, html }) {
  const client = getTransporter();
  if (!client) {
    logger.info('Email skipped (SMTP not configured)', { to, subject });
    return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  try {
    const info = await client.sendMail({
      from: config.smtp.from,
      to,
      subject,
      text,
      html
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    logger.error('Failed to send email', { to, subject, error: err.message });
    return { sent: false, reason: err.message };
  }
}

async function sendPasswordResetEmail(to, name, resetUrl) {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);
  return sendEmail({
    to,
    subject: 'Password Reset Request - Expense Tracker System',
    text: `Hello ${name},\n\nWe received a request to reset your Expense Tracker System password. Use the link below within 30 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0f172a;color:#e2e8f0;border-radius:12px;">
        <h2 style="color:#818cf8;margin-top:0;">Expense Tracker System</h2>
        <p>Hello ${safeName},</p>
        <p>We received a request to reset your password. Click the button below within 30 minutes to set a new password:</p>
        <p style="margin:24px 0;">
          <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Reset Password</a>
        </p>
        <p style="font-size:13px;color:#94a3b8;">If the button doesn't work, copy and paste this URL into your browser:<br>${safeUrl}</p>
        <p style="font-size:13px;color:#94a3b8;">If you didn't request a password reset, no action is needed.</p>
      </div>
    `
  });
}

async function sendNotificationEmail(to, name, title, message) {
  const safeName = escapeHtml(name);
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  return sendEmail({
    to,
    subject: `${title} - Expense Tracker System`,
    text: `Hello ${name},\n\n${title}\n${message}\n\nOpen Expense Tracker System: ${config.appUrl}/notifications.html`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0f172a;color:#e2e8f0;border-radius:12px;">
        <h2 style="color:#818cf8;margin-top:0;">Expense Tracker System</h2>
        <p>Hello ${safeName},</p>
        <div style="padding:16px;background:#1e293b;border-radius:8px;border-left:4px solid #6366f1;">
          <h3 style="margin:0 0 8px;color:#f8fafc;">${safeTitle}</h3>
          <p style="margin:0;color:#cbd5e1;">${safeMessage}</p>
        </div>
        <p style="margin-top:20px;font-size:13px;color:#94a3b8;">You can manage notification preferences anytime in Settings.</p>
      </div>
    `
  });
}

module.exports = {
  sendEmail,
  sendPasswordResetEmail,
  sendNotificationEmail
};
