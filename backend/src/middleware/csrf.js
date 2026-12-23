const { config } = require('../config/env');
const { CSRF_COOKIE_NAME, generateRandomToken, safeCompare } = require('../utils/tokens');
const { ForbiddenError } = require('../utils/errors');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function issueCsrfToken(req, res) {
  let token = req.cookies?.[CSRF_COOKIE_NAME];
  if (!token || typeof token !== 'string' || token.length < 32) {
    token = generateRandomToken(32);
    res.cookie(CSRF_COOKIE_NAME, token, {
      httpOnly: false, // Must be readable by same-origin client JS for double-submit header
      secure: config.cookieSecure,
      sameSite: 'lax',
      path: '/'
    });
  }
  return token;
}

function attachCsrfCookie(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    issueCsrfToken(req, res);
  }
  next();
}

function verifyCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  // Exempt non-cookie health endpoints if any
  if (req.path === '/health') {
    return next();
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get('X-CSRF-Token') || req.get('x-csrf-token');

  if (!cookieToken || !headerToken || !safeCompare(cookieToken, headerToken)) {
    return next(new ForbiddenError('Invalid or missing CSRF token. Please refresh the page and try again.'));
  }

  return next();
}

module.exports = {
  issueCsrfToken,
  attachCsrfCookie,
  verifyCsrf
};
