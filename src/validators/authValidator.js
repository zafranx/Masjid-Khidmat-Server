const Joi = require('joi');

const phoneRegex = /^\+?[1-9]\d{9,14}$/;

const sendOTPSchema = Joi.object({
  phone: Joi.string()
    .pattern(phoneRegex)
    .required()
    .messages({
      'string.pattern.base': 'Please provide a valid phone number',
      'any.required': 'Phone number is required'
    })
});

const verifyOTPSchema = Joi.object({
  phone: Joi.string()
    .pattern(phoneRegex)
    .required()
    .messages({
      'string.pattern.base': 'Please provide a valid phone number',
      'any.required': 'Phone number is required'
    }),
  otp: Joi.string()
    .length(6)
    .pattern(/^[0-9]+$/)
    .required()
    .messages({
      'string.length': 'OTP must be 6 digits',
      'string.pattern.base': 'OTP must contain only numbers',
      'any.required': 'OTP is required'
    }),
  name: Joi.string()
    .max(100)
    .optional()
});

const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string()
    .required()
    .messages({
      'any.required': 'Refresh token is required'
    })
});

const updateProfileSchema = Joi.object({
  name: Joi.string().max(100).optional(),
  email: Joi.string().email().optional(),
  languagePreference: Joi.string().valid('en', 'hi', 'ur', 'ar').optional()
});

// Password validation regex: min 8 chars, 1 uppercase, 1 lowercase, 1 number
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

const registerSchema = Joi.object({
  name: Joi.string()
    .min(2)
    .max(100)
    .required()
    .messages({
      'string.min': 'Name must be at least 2 characters',
      'any.required': 'Name is required'
    }),
  email: Joi.string()
    .email()
    .required()
    .messages({
      'string.email': 'Please provide a valid email',
      'any.required': 'Email is required'
    }),
  phone: Joi.string()
    .pattern(phoneRegex)
    .optional()
    .messages({
      'string.pattern.base': 'Please provide a valid phone number'
    }),
  password: Joi.string()
    .min(8)
    .pattern(passwordRegex)
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain at least one uppercase, one lowercase, and one number',
      'any.required': 'Password is required'
    })
});

const loginSchema = Joi.object({
  identifier: Joi.string()
    .required()
    .messages({
      'any.required': 'Email or phone number is required'
    }),
  password: Joi.string()
    .required()
    .messages({
      'any.required': 'Password is required'
    })
});

const forgotPasswordSchema = Joi.object({
  email: Joi.string()
    .email()
    .required()
    .messages({
      'string.email': 'Please provide a valid email',
      'any.required': 'Email is required'
    })
});

const resetPasswordSchema = Joi.object({
  token: Joi.string()
    .required()
    .messages({
      'any.required': 'Reset token is required'
    }),
  password: Joi.string()
    .min(8)
    .pattern(passwordRegex)
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain at least one uppercase, one lowercase, and one number',
      'any.required': 'Password is required'
    })
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string()
    .allow('')
    .optional(),
  newPassword: Joi.string()
    .min(8)
    .pattern(passwordRegex)
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain at least one uppercase, one lowercase, and one number',
      'any.required': 'New password is required'
    })
});

// Masjid registration schema
const registerMasjidSchema = Joi.object({
  masjidName: Joi.string()
    .min(3)
    .max(200)
    .required()
    .messages({
      'string.min': 'Masjid name must be at least 3 characters',
      'any.required': 'Masjid name is required'
    }),
  street: Joi.string()
    .max(200)
    .optional(),
  city: Joi.string()
    .required()
    .messages({
      'any.required': 'City is required'
    }),
  state: Joi.string()
    .optional(),
  pincode: Joi.string()
    .pattern(/^\d{6}$/)
    .optional()
    .messages({
      'string.pattern.base': 'Please provide a valid 6-digit pincode'
    }),
  phone: Joi.string()
    .pattern(phoneRegex)
    .optional()
    .messages({
      'string.pattern.base': 'Please provide a valid phone number'
    }),
  email: Joi.string()
    .email()
    .required()
    .messages({
      'string.email': 'Please provide a valid email',
      'any.required': 'Email is required for masjid login'
    }),
  password: Joi.string()
    .min(8)
    .pattern(passwordRegex)
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain at least one uppercase, one lowercase, and one number',
      'any.required': 'Password is required'
    }),
  adminName: Joi.string()
    .min(2)
    .max(100)
    .required()
    .messages({
      'string.min': 'Admin name must be at least 2 characters',
      'any.required': 'Admin name is required'
    }),
  adminPhone: Joi.string()
    .pattern(phoneRegex)
    .required()
    .messages({
      'string.pattern.base': 'Please provide a valid phone number',
      'any.required': 'Admin phone number is required'
    }),
  coordinates: Joi.object({
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required()
  }).optional()
});

// Masjid login schema
const loginMasjidSchema = Joi.object({
  identifier: Joi.string()
    .required()
    .messages({
      'any.required': 'Masjid code or email is required'
    }),
  password: Joi.string()
    .required()
    .messages({
      'any.required': 'Password is required'
    })
});

module.exports = {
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
};
