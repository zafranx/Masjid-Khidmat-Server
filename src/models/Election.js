const mongoose = require('mongoose');
const crypto = require('crypto');

const candidateSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  name: {
    type: String,
    required: true
  },
  photo: String,
  description: String,
  voteCount: {
    type: Number,
    default: 0
  }
});

const electionSchema = new mongoose.Schema({
  masjid: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Masjid',
    required: true
  },
  title: {
    type: String,
    required: [true, 'Election title is required']
  },
  description: String,
  position: {
    type: String,
    enum: ['sadar', 'secretary', 'treasurer', 'committee_member', 'other'],
    required: true
  },
  candidates: [candidateSchema],
  eligibleVoters: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  totalEligibleVoters: {
    type: Number,
    default: 0
  },
  totalVotesCast: {
    type: Number,
    default: 0
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['draft', 'upcoming', 'active', 'ended', 'cancelled'],
    default: 'draft'
  },
  resultPublished: {
    type: Boolean,
    default: false
  },
  winner: {
    type: mongoose.Schema.Types.ObjectId
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  settings: {
    showLiveResults: {
      type: Boolean,
      default: false
    },
    allowAbstain: {
      type: Boolean,
      default: false
    },
    requireVerification: {
      type: Boolean,
      default: true
    }
  }
}, {
  timestamps: true
});

// Indexes
electionSchema.index({ masjid: 1, status: 1 });
electionSchema.index({ startDate: 1, endDate: 1 });

// Update voter count
electionSchema.pre('save', function(next) {
  this.totalEligibleVoters = this.eligibleVoters.length;
  next();
});

module.exports = mongoose.model('Election', electionSchema);
