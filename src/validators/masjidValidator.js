const Joi = require('joi');

const createMasjidSchema = Joi.object({
  name: Joi.string()
    .max(200)
    .required()
    .messages({
      'any.required': 'Masjid name is required',
      'string.max': 'Name cannot exceed 200 characters'
    }),
  address: Joi.object({
    street: Joi.string().optional(),
    city: Joi.string().required().messages({
      'any.required': 'City is required'
    }),
    state: Joi.string().optional(),
    pincode: Joi.string().optional(),
    country: Joi.string().default('India')
  }).required(),
  location: Joi.object({
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required()
  }).optional(),
  whatsappGroupLink: Joi.string().uri().optional(),
  description: Joi.string().max(1000).optional()
});

const updateMasjidSchema = Joi.object({
  name: Joi.string().max(200).optional(),
  address: Joi.object({
    street: Joi.string().optional(),
    city: Joi.string().optional(),
    state: Joi.string().optional(),
    pincode: Joi.string().optional(),
    country: Joi.string().optional()
  }).optional(),
  location: Joi.object({
    latitude: Joi.number().min(-90).max(90),
    longitude: Joi.number().min(-180).max(180)
  }).optional(),
  whatsappGroupLink: Joi.string().uri().allow('').optional(),
  description: Joi.string().max(1000).allow('').optional(),
  settings: Joi.object({
    allowPublicDonations: Joi.boolean(),
    requireDonorPhone: Joi.boolean(),
    defaultReceiptLanguage: Joi.string().valid('en', 'hi', 'ur', 'ar')
  }).optional()
});

const prayerTimesSchema = Joi.object({
  fajr: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  zuhr: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  asr: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  maghrib: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  isha: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  juma: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional(),
  jumaKhutba: Joi.string().pattern(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).optional()
});

const committeeSchema = Joi.object({
  position: Joi.string()
    .valid('imam', 'sadar', 'secretary', 'treasurer', 'member')
    .required(),
  name: Joi.string().required(),
  phone: Joi.string().optional(),
  userId: Joi.string().optional()
});

module.exports = {
  createMasjidSchema,
  updateMasjidSchema,
  prayerTimesSchema,
  committeeSchema
};
