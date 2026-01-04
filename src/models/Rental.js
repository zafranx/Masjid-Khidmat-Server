const mongoose = require('mongoose');
const { calculateRent } = require('../utils/helpers');

const rentalSchema = new mongoose.Schema({
  masjid: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Masjid',
    required: true
  },
  item: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Inventory',
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  borrowerName: {
    type: String,
    required: true
  },
  borrowerPhone: {
    type: String,
    required: true
  },
  borrowerAddress: String,
  quantity: {
    type: Number,
    default: 1,
    min: 1
  },
  purpose: String,
  startDate: {
    type: Date,
    required: true
  },
  expectedReturnDate: {
    type: Date,
    required: true
  },
  actualReturnDate: Date,
  rentPerDay: {
    type: Number,
    default: 0
  },
  estimatedRent: {
    type: Number,
    default: 0
  },
  actualRent: {
    type: Number,
    default: 0
  },
  depositPaid: {
    type: Number,
    default: 0
  },
  depositReturned: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'active', 'returned', 'overdue', 'cancelled'],
    default: 'pending'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  returnedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  condition: {
    atPickup: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'needs_repair'],
      default: 'good'
    },
    atReturn: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'damaged']
    }
  },
  notes: String,
  transaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction'
  }
}, {
  timestamps: true
});

// Indexes
rentalSchema.index({ masjid: 1, status: 1 });
rentalSchema.index({ user: 1, status: 1 });
rentalSchema.index({ item: 1, status: 1 });
rentalSchema.index({ startDate: 1, expectedReturnDate: 1 });

// Calculate estimated rent before saving
rentalSchema.pre('save', function(next) {
  if (this.isNew || this.isModified('startDate') || this.isModified('expectedReturnDate')) {
    this.estimatedRent = calculateRent(
      this.startDate,
      this.expectedReturnDate,
      this.rentPerDay
    ) * this.quantity;
  }
  next();
});

// Calculate actual rent when returned
rentalSchema.methods.processReturn = function(returnDate, conditionAtReturn) {
  this.actualReturnDate = returnDate || new Date();
  this.condition.atReturn = conditionAtReturn;
  this.actualRent = calculateRent(
    this.startDate,
    this.actualReturnDate,
    this.rentPerDay
  ) * this.quantity;
  this.status = 'returned';
  return this.actualRent;
};

// Update inventory availability
rentalSchema.post('save', async function(doc) {
  const Inventory = mongoose.model('Inventory');

  if (doc.status === 'approved' || doc.status === 'active') {
    await Inventory.findByIdAndUpdate(doc.item, {
      $inc: { availableQuantity: -doc.quantity }
    });
  } else if (doc.status === 'returned' || doc.status === 'cancelled') {
    await Inventory.findByIdAndUpdate(doc.item, {
      $inc: { availableQuantity: doc.quantity }
    });
  }
});

module.exports = mongoose.model('Rental', rentalSchema);
