const Joi = require('joi');

const phoneRegex = /^\+?[1-9]\d{9,14}$/;

const createMemberSchema = Joi.object({
  name: Joi.string()
    .min(2)
    .max(100)
    .required()
    .messages({
      'string.min': 'Name must be at least 2 characters',
      'any.required': 'Name is required'
    }),
  phone: Joi.string()
    .pattern(phoneRegex)
    .required()
    .messages({
      'string.pattern.base': 'Please provide a valid phone number',
      'any.required': 'Phone number is required'
    }),
  email: Joi.string()
    .email()
    .optional()
    .messages({
      'string.email': 'Please provide a valid email'
    }),
  role: Joi.string()
    .valid('admin', 'collector', 'inventory_manager', 'expense_manager', 'donation_manager', 'member')
    .default('member')
    .messages({
      'any.only': 'Invalid role specified'
    }),
  isVoter: Joi.boolean()
    .default(false),
  sendCredentials: Joi.string()
    .valid('none', 'email', 'whatsapp', 'both')
    .default('none')
    .messages({
      'any.only': 'Invalid sendCredentials option'
    })
});

const updateMemberSchema = Joi.object({
  role: Joi.string()
    .valid('admin', 'collector', 'inventory_manager', 'expense_manager', 'donation_manager', 'member')
    .optional()
    .messages({
      'any.only': 'Invalid role specified'
    }),
  status: Joi.string()
    .valid('pending', 'verified', 'rejected')
    .optional()
    .messages({
      'any.only': 'Invalid status specified'
    }),
  isVoter: Joi.boolean()
    .optional()
}).min(1).messages({
  'object.min': 'At least one field must be provided to update'
});

module.exports = {
  createMemberSchema,
  updateMemberSchema
};
