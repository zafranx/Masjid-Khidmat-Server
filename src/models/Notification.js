const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  masjid: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Masjid'
  },
  type: {
    type: String,
    enum: [
      'donation_received',
      'rental_request',
      'rental_approved',
      'rental_rejected',
      'rental_returned',
      'election_started',
      'election_ended',
      'vote_confirmation',
      'membership_approved',
      'membership_rejected',
      'announcement',
      'prayer_time_update'
    ],
    required: true
  },
  title: {
    type: String,
    required: true
  },
  body: {
    type: String,
    required: true
  },
  data: {
    type: mongoose.Schema.Types.Mixed
  },
  isRead: {
    type: Boolean,
    default: false
  },
  isPushSent: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Indexes
notificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ masjid: 1, type: 1 });

// TTL index - auto delete notifications older than 90 days
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7776000 });

module.exports = mongoose.model('Notification', notificationSchema);
