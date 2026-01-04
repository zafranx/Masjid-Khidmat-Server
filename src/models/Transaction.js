const mongoose = require('mongoose');
const { generateReceiptNumber } = require('../utils/helpers');

const transactionSchema = new mongoose.Schema({
  masjid: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Masjid',
    required: true
  },
  type: {
    type: String,
    enum: ['credit', 'debit'],
    required: true
  },
  category: {
    type: String,
    enum: [
      'donation',
      'rent_income',
      'other_income',
      'electricity',
      'water',
      'maintenance',
      'salary',
      'construction',
      'equipment',
      'event',
      'other_expense'
    ],
    required: true
  },
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [1, 'Amount must be at least 1']
  },
  receiptNumber: {
    type: String,
    unique: true,
    sparse: true
  },
  donor: {
    name: {
      type: String,
      required: function() { return this.type === 'credit'; }
    },
    phone: String,
    address: String,
    isAnonymous: {
      type: Boolean,
      default: false
    }
  },
  description: {
    type: String,
    maxlength: 500
  },
  paymentMode: {
    type: String,
    enum: ['cash', 'upi', 'bank_transfer', 'cheque', 'other'],
    default: 'cash'
  },
  paymentDetails: {
    transactionId: String,
    bankName: String,
    chequeNumber: String
  },
  isManualEntry: {
    type: Boolean,
    default: true
  },
  collectedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  attachments: [{
    url: String,
    type: String
  }],
  whatsappSent: {
    toGroup: { type: Boolean, default: false },
    toDonor: { type: Boolean, default: false }
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'approved'
  }
}, {
  timestamps: true
});

// Indexes for faster queries
transactionSchema.index({ masjid: 1, type: 1, createdAt: -1 });
transactionSchema.index({ masjid: 1, category: 1 });
transactionSchema.index({ masjid: 1, 'donor.phone': 1 });
transactionSchema.index({ receiptNumber: 1 });
transactionSchema.index({ createdAt: -1 });

// Generate receipt number before saving donations
transactionSchema.pre('save', async function(next) {
  if (this.isNew && this.type === 'credit' && !this.receiptNumber) {
    const Masjid = mongoose.model('Masjid');
    const masjid = await Masjid.findById(this.masjid);
    this.receiptNumber = generateReceiptNumber(masjid.code);
  }
  next();
});

// Update masjid stats after transaction
transactionSchema.post('save', async function(doc) {
  const Masjid = mongoose.model('Masjid');

  if (doc.status === 'approved') {
    const updateQuery = doc.type === 'credit'
      ? { $inc: { 'stats.totalDonations': doc.amount, 'stats.balance': doc.amount } }
      : { $inc: { 'stats.totalExpenses': doc.amount, 'stats.balance': -doc.amount } };

    await Masjid.findByIdAndUpdate(doc.masjid, updateQuery);
  }
});

// Static method to get summary
transactionSchema.statics.getSummary = async function(masjidId, startDate, endDate) {
  const match = {
    masjid: new mongoose.Types.ObjectId(masjidId),
    status: 'approved',
    createdAt: {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    }
  };

  const summary = await this.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$type',
        total: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    }
  ]);

  const categoryWise = await this.aggregate([
    { $match: match },
    {
      $group: {
        _id: { type: '$type', category: '$category' },
        total: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    },
    { $sort: { '_id.type': 1, total: -1 } }
  ]);

  return { summary, categoryWise };
};

module.exports = mongoose.model('Transaction', transactionSchema);
