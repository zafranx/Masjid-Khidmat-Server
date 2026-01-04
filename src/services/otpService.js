const twilio = require('twilio');
const { generateOTP } = require('../utils/helpers');
const logger = require('../utils/logger');

// Initialize Twilio client
let twilioClient = null;

const initTwilio = () => {
  if (!twilioClient && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    twilioClient = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );
  }
  return twilioClient;
};

// Send OTP via SMS
const sendOTP = async (phone) => {
  const otp = generateOTP();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  // In development, log OTP instead of sending SMS
  if (process.env.NODE_ENV === 'development') {
    logger.info(`[DEV] OTP for ${phone}: ${otp}`);
    return { otp, expiresAt };
  }

  const client = initTwilio();

  if (!client) {
    logger.warn('Twilio not configured. Using dev mode OTP.');
    logger.info(`[DEV] OTP for ${phone}: ${otp}`);
    return { otp, expiresAt };
  }

  try {
    await client.messages.create({
      body: `Your Masjid Khidmat verification code is: ${otp}. Valid for 10 minutes. Do not share this code.`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phone
    });

    logger.info(`OTP sent successfully to ${phone}`);
    return { otp, expiresAt };
  } catch (error) {
    logger.error(`Failed to send OTP to ${phone}:`, error);
    throw new Error('Failed to send OTP. Please try again.');
  }
};

// Verify OTP
const verifyOTP = (storedOTP, providedOTP, expiresAt) => {
  if (!storedOTP || !expiresAt) {
    return { valid: false, message: 'No OTP found. Please request a new one.' };
  }

  if (new Date() > new Date(expiresAt)) {
    return { valid: false, message: 'OTP has expired. Please request a new one.' };
  }

  if (storedOTP !== providedOTP) {
    return { valid: false, message: 'Invalid OTP. Please check and try again.' };
  }

  return { valid: true };
};

module.exports = {
  sendOTP,
  verifyOTP
};
