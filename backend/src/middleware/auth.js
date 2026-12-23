const User = require('../models/User');
const { UnauthorizedError } = require('../utils/errors');
const { AUTH_COOKIE_NAME, verifyAuthToken, clearAuthCookie } = require('../utils/tokens');
const { asyncHandler } = require('../utils/response');

const requireAuth = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    throw new UnauthorizedError('Authentication required. Please sign in.');
  }

  let decoded;
  try {
    decoded = verifyAuthToken(token);
  } catch (err) {
    clearAuthCookie(res);
    if (err.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Your session has expired. Please sign in again.');
    }
    throw new UnauthorizedError('Invalid authentication session. Please sign in again.');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    clearAuthCookie(res);
    throw new UnauthorizedError('Account not found. Please sign in again.');
  }

  if (typeof decoded.tv === 'number' && decoded.tv !== user.tokenVersion) {
    clearAuthCookie(res);
    throw new UnauthorizedError('Session invalidated. Please sign in again.');
  }

  req.user = user;
  req.userId = user._id;
  next();
});

module.exports = {
  requireAuth
};
