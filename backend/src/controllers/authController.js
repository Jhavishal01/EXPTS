const https = require('https');
const User = require('../models/User');
const PasswordResetToken = require('../models/PasswordResetToken');
const { config } = require('../config/env');
const { hashPassword, comparePassword } = require('../utils/password');
const {
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  generateRandomToken,
  hashToken
} = require('../utils/tokens');
const { issueCsrfToken } = require('../middleware/csrf');
const { seedDefaultCategories } = require('../services/categorySeedService');
const { sendPasswordResetEmail } = require('../services/emailService');
const { createNotification } = require('../services/notificationService');
const {
  AppError,
  BadRequestError,
  ConflictError,
  UnauthorizedError
} = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    authProvider: user.authProvider,
    currency: user.currency,
    timezone: user.timezone,
    theme: user.theme,
    notificationPreferences: user.notificationPreferences,
    budgetGuide: user.budgetGuide,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt
  };
}

function verifyGoogleIdToken(idToken) {
  return new Promise((resolve, reject) => {
    const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
    https.get(url, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          return reject(new UnauthorizedError('Invalid Google identity token'));
        }
        try {
          resolve(JSON.parse(body));
        } catch (err) {
          reject(new UnauthorizedError('Invalid Google verification response'));
        }
      });
    }).on('error', () => reject(new AppError('Failed to verify Google identity token', 502, 'GOOGLE_VERIFY_ERROR')));
  });
}

const getCsrf = (req, res) => {
  const token = issueCsrfToken(req, res);
  return sendSuccess(res, { csrfToken: token }, 'CSRF token issued');
};

const getAuthConfig = (_req, res) => {
  return sendSuccess(res, {
    googleEnabled: config.isGoogleConfigured,
    googleClientId: config.isGoogleConfigured ? config.google.clientId : null,
    emailEnabled: config.isEmailConfigured
  });
};

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    authProvider: 'local',
    lastLoginAt: new Date()
  });

  await seedDefaultCategories(user._id);

  const token = signAuthToken(user._id, user.tokenVersion);
  setAuthCookie(res, token);
  issueCsrfToken(req, res);

  await createNotification({
    userId: user._id,
    type: 'security',
    title: 'Welcome to Expense Tracker System',
    message: 'Your account has been created securely. Add your first account to start tracking real finances.',
    severity: 'info',
    linkUrl: '/accounts.html',
    dedupKey: `welcome:${user._id}`
  });

  return sendSuccess(res, { user: sanitizeUser(user) }, 'Account created successfully', 201);
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user || !user.passwordHash) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const match = await comparePassword(password, user.passwordHash);
  if (!match) {
    throw new UnauthorizedError('Invalid email or password');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken(user._id, user.tokenVersion);
  setAuthCookie(res, token);
  issueCsrfToken(req, res);

  return sendSuccess(res, { user: sanitizeUser(user) }, 'Signed in successfully');
});

const googleLogin = asyncHandler(async (req, res) => {
  if (!config.isGoogleConfigured) {
    throw new AppError('Google Sign-In is not configured on this server', 503, 'GOOGLE_NOT_CONFIGURED');
  }

  const { credential } = req.body;
  if (!credential) {
    throw new BadRequestError('Google credential token is required');
  }

  const payload = await verifyGoogleIdToken(credential);
  if (payload.aud !== config.google.clientId || String(payload.email_verified) !== 'true') {
    throw new UnauthorizedError('Google account verification failed');
  }

  const email = String(payload.email).toLowerCase().trim();
  let user = await User.findOne({ email });

  if (!user) {
    user = await User.create({
      name: String(payload.name || email.split('@')[0]).slice(0, 80),
      email,
      authProvider: 'google',
      googleId: payload.sub,
      lastLoginAt: new Date()
    });
    await seedDefaultCategories(user._id);
  } else {
    if (!user.googleId) user.googleId = payload.sub;
    user.lastLoginAt = new Date();
    await user.save();
  }

  const token = signAuthToken(user._id, user.tokenVersion);
  setAuthCookie(res, token);
  issueCsrfToken(req, res);

  return sendSuccess(res, { user: sanitizeUser(user) }, 'Signed in with Google');
});

const logout = asyncHandler(async (_req, res) => {
  clearAuthCookie(res);
  return sendSuccess(res, null, 'Signed out successfully');
});

const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: sanitizeUser(req.user) });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase().trim();
  const genericMsg = 'If an account exists with that email, a password reset link has been sent.';

  if (!config.isEmailConfigured) {
    return sendSuccess(
      res,
      { emailConfigured: false },
      'Email service is not configured on this server. Contact the administrator to configure SMTP credentials for password reset.'
    );
  }

  const user = await User.findOne({ email });
  if (!user) {
    return sendSuccess(res, { emailConfigured: true }, genericMsg);
  }

  // Invalidate prior unused tokens for this user
  await PasswordResetToken.updateMany({ userId: user._id, used: false }, { used: true, usedAt: new Date() });

  const rawToken = generateRandomToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await PasswordResetToken.create({
    userId: user._id,
    tokenHash,
    expiresAt
  });

  const resetUrl = `${config.appUrl}/reset-password.html?token=${encodeURIComponent(rawToken)}`;
  await sendPasswordResetEmail(user.email, user.name, resetUrl);

  return sendSuccess(res, { emailConfigured: true }, genericMsg);
});

const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = hashToken(token);

  const resetRecord = await PasswordResetToken.findOne({
    tokenHash,
    used: false,
    expiresAt: { $gt: new Date() }
  });

  if (!resetRecord) {
    throw new BadRequestError('This password reset link is invalid or has expired');
  }

  const user = await User.findById(resetRecord.userId).select('+passwordHash');
  if (!user) {
    throw new BadRequestError('Account no longer exists');
  }

  user.passwordHash = await hashPassword(password);
  user.authProvider = 'local';
  user.tokenVersion += 1; // Revoke all existing sessions
  await user.save();

  resetRecord.used = true;
  resetRecord.usedAt = new Date();
  await resetRecord.save();

  await createNotification({
    userId: user._id,
    type: 'security',
    title: 'Password reset completed',
    message: 'Your account password was successfully reset. All previous sessions have been signed out.',
    severity: 'info',
    linkUrl: '/settings.html',
    sendEmailIfEnabled: true
  });

  clearAuthCookie(res);
  return sendSuccess(res, null, 'Password has been reset successfully. Please sign in with your new password.');
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.userId).select('+passwordHash');

  if (!user.passwordHash) {
    throw new BadRequestError('This account uses external sign-in and has no local password');
  }

  const isValid = await comparePassword(currentPassword, user.passwordHash);
  if (!isValid) {
    throw new BadRequestError('Current password is incorrect');
  }

  if (currentPassword === newPassword) {
    throw new BadRequestError('New password must be different from your current password');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.tokenVersion += 1;
  await user.save();

  // Issue fresh token so the active session continues smoothly
  const freshToken = signAuthToken(user._id, user.tokenVersion);
  setAuthCookie(res, freshToken);

  await createNotification({
    userId: user._id,
    type: 'security',
    title: 'Password changed',
    message: 'Your password was updated. Other active sessions have been signed out.',
    severity: 'info',
    linkUrl: '/settings.html',
    sendEmailIfEnabled: true
  });

  return sendSuccess(res, null, 'Password changed successfully');
});

module.exports = {
  sanitizeUser,
  getCsrf,
  getAuthConfig,
  register,
  login,
  googleLogin,
  logout,
  me,
  forgotPassword,
  resetPassword,
  changePassword
};
