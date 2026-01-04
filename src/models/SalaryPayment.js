const mongoose = require('mongoose');

const salaryPaymentSchema = new mongoose.Schema({
  masjid: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Masjid',
    required: true
  },
  imam: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  month: {
    type: Number,
    required: true,
    min: 1,
    max: 12
  },
  year: {
    type: Number,
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  baseSalary: {
    type: Number,
    required: true
  },
  bonus: {
    type: Number,
    default: 0
  },
  deductions: {
    type: Number,
    default: 0
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'bank_transfer', 'upi', 'cheque'],
    default: 'cash'
  },
  paymentDate: {
    type: Date,
    default: Date.now
  },
  transactionReference: String,
  status: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'cancelled'],
    default: 'pending'
  },
  paidBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  notes: String,
  // Link to transaction for accounting
  transaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction'
  }
}, {
  timestamps: true
});

// Indexes
salaryPaymentSchema.index({ masjid: 1, imam: 1, month: 1, year: 1 }, { unique: true });
salaryPaymentSchema.index({ masjid: 1, status: 1 });
salaryPaymentSchema.index({ imam: 1, year: 1 });
salaryPaymentSchema.index({ paymentDate: -1 });

// Ensure no duplicate payment for same month
salaryPaymentSchema.pre('save', async function(next) {
  if (this.isNew) {
    const existing = await this.constructor.findOne({
      masjid: this.masjid,
      imam: this.imam,
      month: this.month,
      year: this.year,
      status: { $ne: 'cancelled' }
    });

    if (existing) {
      const error = new Error('Salary payment for this month already exists');
      error.statusCode = 400;
      return next(error);
    }
  }
  next();
});

// Static method to get pending salaries
salaryPaymentSchema.statics.getPendingSalaries = async function(masjidId) {
  const User = mongoose.model('User');

  // Get all imams for this masjid
  const imams = await User.find({
    'memberships.masjid': masjidId,
    'memberships.role': 'imam',
    'memberships.status': 'verified'
  });

  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const pendingSalaries = [];

  for (const imam of imams) {
    const membership = imam.memberships.find(
      m => m.masjid.toString() === masjidId.toString() && m.role === 'imam'
    );

    if (!membership || !membership.salary) continue;

    // Check if salary for current month is paid
    const existingPayment = await this.findOne({
      masjid: masjidId,
      imam: imam._id,
      month: currentMonth,
      year: currentYear,
      status: 'paid'
    });

    if (!existingPayment) {
      pendingSalaries.push({
        imam: {
          _id: imam._id,
          name: imam.name,
          phone: imam.phone
        },
        salary: membership.salary,
        month: currentMonth,
        year: currentYear,
        paymentDay: membership.salaryPaymentDay,
        bankDetails: membership.bankDetails
      });
    }
  }

  return pendingSalaries;
};

// Static method to get salary history for an imam
salaryPaymentSchema.statics.getSalaryHistory = async function(imamId, year) {
  return this.find({
    imam: imamId,
    year: year || new Date().getFullYear(),
    status: 'paid'
  })
    .sort({ month: -1 })
    .populate('paidBy', 'name');
};

module.exports = mongoose.model('SalaryPayment', salaryPaymentSchema);
