const Joi = require('joi');

const createElectionSchema = Joi.object({
  masjidId: Joi.string().required().messages({
    'any.required': 'Masjid ID is required'
  }),
  title: Joi.string()
    .max(200)
    .required()
    .messages({
      'any.required': 'Election title is required'
    }),
  description: Joi.string().max(1000).optional(),
  position: Joi.string()
    .valid('sadar', 'secretary', 'treasurer', 'committee_member', 'other')
    .required()
    .messages({
      'any.required': 'Position is required'
    }),
  startDate: Joi.date()
    .greater('now')
    .required()
    .messages({
      'date.greater': 'Start date must be in the future',
      'any.required': 'Start date is required'
    }),
  endDate: Joi.date()
    .greater(Joi.ref('startDate'))
    .required()
    .messages({
      'date.greater': 'End date must be after start date',
      'any.required': 'End date is required'
    }),
  settings: Joi.object({
    showLiveResults: Joi.boolean().default(false),
    allowAbstain: Joi.boolean().default(false),
    requireVerification: Joi.boolean().default(true)
  }).optional()
});

const addCandidateSchema = Joi.object({
  name: Joi.string().required().messages({
    'any.required': 'Candidate name is required'
  }),
  userId: Joi.string().optional(),
  description: Joi.string().max(500).optional(),
  photo: Joi.string().optional()
});

const addVotersSchema = Joi.object({
  voterIds: Joi.array()
    .items(Joi.string())
    .min(1)
    .required()
    .messages({
      'array.min': 'At least one voter must be added',
      'any.required': 'Voter IDs are required'
    })
});

const castVoteSchema = Joi.object({
  electionId: Joi.string().required().messages({
    'any.required': 'Election ID is required'
  }),
  candidateId: Joi.string().required().messages({
    'any.required': 'Candidate ID is required'
  })
});

module.exports = {
  createElectionSchema,
  addCandidateSchema,
  addVotersSchema,
  castVoteSchema
};
