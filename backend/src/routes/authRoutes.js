const express = require('express');
const ctrl = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { authLimiter, passwordResetLimiter } = require('../middleware/rateLimiter');
const { handleValidation } = require('../middleware/validate');
const {
  registerValidator,
  loginValidator,
  forgotPasswordValidator,
  resetPasswordValidator,
  changePasswordValidator
} = require('../validators/authValidators');

const router = express.Router();

router.get('/csrf', ctrl.getCsrf);
router.get('/config', ctrl.getAuthConfig);
router.get('/me', requireAuth, ctrl.me);

router.post('/register', authLimiter, registerValidator, handleValidation, ctrl.register);
router.post('/login', authLimiter, loginValidator, handleValidation, ctrl.login);
router.post('/google', authLimiter, ctrl.googleLogin);
router.post('/logout', ctrl.logout);

router.post('/forgot-password', passwordResetLimiter, forgotPasswordValidator, handleValidation, ctrl.forgotPassword);
router.post('/reset-password', passwordResetLimiter, resetPasswordValidator, handleValidation, ctrl.resetPassword);
router.post('/change-password', requireAuth, authLimiter, changePasswordValidator, handleValidation, ctrl.changePassword);

module.exports = router;
