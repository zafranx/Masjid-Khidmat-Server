const Joi = require('joi');

const createDonationSchema = Joi.object({
  masjidId: Joi.string().required().messages({
    'any.required': 'Masjid ID is required'
  }),
  amount: Joi.number()
    .min(1)
    .required()
    .messages({
      'number.min': 'Amount must be at least 1',
      'any.required': 'Amount is required'
    }),
  donor: Joi.object({
    name: Joi.string().required().messages({
      'any.required': 'Donor name is required'
    }),
    phone: Joi.string().optional(),
    address: Joi.string().optional(),
    isAnonymous: Joi.boolean().default(false)
  }).required(),
  category: Joi.string()
    .valid('donation', 'rent_income', 'other_income')
    .default('donation'),
  description: Joi.string().max(500).allow('', null).optional(),
  paymentMode: Joi.string()
    .valid('cash', 'upi', 'bank_transfer', 'cheque', 'other')
    .default('cash'),
  paymentDetails: Joi.object({
    transactionId: Joi.string().optional(),
    bankName: Joi.string().optional(),
    chequeNumber: Joi.string().optional()
  }).optional()
});

const createExpenseSchema = Joi.object({
  masjidId: Joi.string().required().messages({
    'any.required': 'Masjid ID is required'
  }),
  amount: Joi.number()
    .min(1)
    .required()
    .messages({
      'number.min': 'Amount must be at least 1',
      'any.required': 'Amount is required'
    }),
  category: Joi.string()
    .valid('electricity', 'water', 'maintenance', 'salary', 'construction', 'equipment', 'event', 'other_expense')
    .required()
    .messages({
      'any.required': 'Expense category is required'
    }),
  description: Joi.string().max(500).required().messages({
    'any.required': 'Description is required for expenses'
  }),
  paymentMode: Joi.string()
    .valid('cash', 'upi', 'bank_transfer', 'cheque', 'other')
    .default('cash'),
  paymentDetails: Joi.object({
    transactionId: Joi.string().optional(),
    bankName: Joi.string().optional(),
    chequeNumber: Joi.string().optional()
  }).optional()
});

const getTransactionsSchema = Joi.object({
  masjidId: Joi.string().required(),
  type: Joi.string().valid('credit', 'debit').optional(),
  category: Joi.string().optional(),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
  page: Joi.number().min(1).default(1),
  limit: Joi.number().min(1).max(100).default(20)
});

module.exports = {
  createDonationSchema,
  createExpenseSchema,
  getTransactionsSchema
};
