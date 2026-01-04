const rateLimit = require('express-rate-limit');
const AppError = require('../utils/AppError');

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Stricter limiter for auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 requests per 15 minutes
  message: {
    success: false,
    message: 'Too many login attempts, please try again after 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// OTP rate limiter - prevent OTP spam
const otpLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 3, // 3 OTP requests per minute
  message: {
    success: false,
    message: 'Too many OTP requests. Please wait a minute before requesting again.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Voting rate limiter - extra security
const voteLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 vote attempts per hour (in case of errors)
  message: {
    success: false,
    message: 'Voting rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Donation entry limiter
const donationLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 donations per minute
  message: {
    success: false,
    message: 'Too many donation entries. Please slow down.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

module.exports = {
  apiLimiter,
  authLimiter,
  otpLimiter,
  voteLimiter,
  donationLimiter
};
