const mongoose = require('mongoose');
const { generateVoteHash } = require('../utils/helpers');

const voteSchema = new mongoose.Schema({
  election: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Election',
    required: true
  },
  voter: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  candidate: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  voteHash: {
    type: String,
    required: true,
    unique: true
  },
  isAbstain: {
    type: Boolean,
    default: false
  },
  ipAddress: String,
  userAgent: String,
  verifiedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Compound unique index to prevent double voting
voteSchema.index({ election: 1, voter: 1 }, { unique: true });
voteSchema.index({ voteHash: 1 }, { unique: true });

// Generate vote hash before saving
voteSchema.pre('save', function(next) {
  if (this.isNew) {
    this.voteHash = generateVoteHash(
      this.election.toString(),
      this.voter.toString(),
      Date.now()
    );
  }
  next();
});

// After vote is cast, update election count
voteSchema.post('save', async function(doc) {
  const Election = mongoose.model('Election');

  await Election.findOneAndUpdate(
    { _id: doc.election, 'candidates._id': doc.candidate },
    {
      $inc: {
        totalVotesCast: 1,
        'candidates.$.voteCount': 1
      }
    }
  );
});

module.exports = mongoose.model('Vote', voteSchema);
