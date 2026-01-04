const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { authLimiter, otpLimiter } = require('../middleware/rateLimiter');
const {
  sendOTPSchema,
  verifyOTPSchema,
  refreshTokenSchema,
  updateProfileSchema,
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  registerMasjidSchema,
  loginMasjidSchema
} = require('../validators/authValidator');

// Public routes - OTP based
router.post('/send-otp', otpLimiter, validate(sendOTPSchema), authController.sendOTPHandler);
router.post('/verify-otp', authLimiter, validate(verifyOTPSchema), authController.verifyOTPHandler);

// Public routes - Email/Password based
router.post('/register', authLimiter, validate(registerSchema), authController.register);
router.post('/login', authLimiter, validate(loginSchema), authController.login);
router.post('/forgot-password', otpLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), authController.resetPassword);

// Masjid auth routes
router.post('/register-masjid', authLimiter, validate(registerMasjidSchema), authController.registerMasjid);
router.post('/register-masjid-only', authLimiter, authController.registerMasjidOnly);
router.post('/login-masjid', authLimiter, validate(loginMasjidSchema), authController.loginMasjid);

// Public route - Token refresh
router.post('/refresh-token', validate(refreshTokenSchema), authController.refreshToken);

// Protected routes
router.use(protect);
router.post('/logout', authController.logout);
router.get('/me', authController.getMe);
router.patch('/profile', validate(updateProfileSchema), authController.updateProfile);
router.patch('/push-token', authController.updatePushToken);
router.patch('/change-password', validate(changePasswordSchema), authController.changePassword);

module.exports = router;
