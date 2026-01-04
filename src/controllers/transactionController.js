const { Transaction, Masjid } = require('../models');
const { notifyMasjidAdmins } = require('../services/notificationService');
const { generateDonationMessage, generateWhatsAppURL, formatDate } = require('../services/whatsappService');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getPagination, formatCurrency } = require('../utils/helpers');

// @desc    Add donation
// @route   POST /api/v1/transactions/donation
// @access  Private (Admin/Collector)
exports.addDonation = catchAsync(async (req, res, next) => {
  const {
    masjidId,
    amount,
    donor,
    category = 'donation',
    description,
    paymentMode,
    paymentDetails
  } = req.body;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  const transaction = await Transaction.create({
    masjid: masjidId,
    type: 'credit',
    category,
    amount,
    donor,
    description,
    paymentMode,
    paymentDetails,
    collectedBy: req.user._id,
    isManualEntry: true,
    status: 'approved'
  });

  // Generate WhatsApp messages
  const language = req.user.languagePreference || masjid.settings.defaultReceiptLanguage || 'hi';
  const date = formatDate(transaction.createdAt, language);

  const messages = generateDonationMessage(
    language,
    donor.isAnonymous ? 'Anonymous Donor' : donor.name,
    formatCurrency(amount),
    masjid.name,
    date,
    transaction.receiptNumber
  );

  // Generate WhatsApp URLs
  const whatsappUrls = {
    groupUrl: generateWhatsAppURL(messages.groupMessage),
    donorUrl: donor.phone ? generateWhatsAppURL(messages.donorMessage, donor.phone) : null
  };

  // Notify admins
  await notifyMasjidAdmins(
    masjidId,
    'donation_received',
    'New Donation Received',
    `${donor.isAnonymous ? 'Anonymous' : donor.name} donated ${formatCurrency(amount)}`,
    { transactionId: transaction._id }
  );

  res.status(201).json({
    success: true,
    message: 'Donation recorded successfully',
    data: {
      transaction,
      whatsappUrls,
      messages
    }
  });
});

// @desc    Add expense
// @route   POST /api/v1/transactions/expense
// @access  Private (Admin only)
exports.addExpense = catchAsync(async (req, res, next) => {
  const {
    masjidId,
    amount,
    category,
    description,
    paymentMode,
    paymentDetails
  } = req.body;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  const transaction = await Transaction.create({
    masjid: masjidId,
    type: 'debit',
    category,
    amount,
    description,
    paymentMode,
    paymentDetails,
    collectedBy: req.user._id,
    approvedBy: req.user._id,
    status: 'approved'
  });

  res.status(201).json({
    success: true,
    message: 'Expense recorded successfully',
    data: transaction
  });
});

// @desc    Get transactions
// @route   GET /api/v1/transactions
// @access  Private
exports.getTransactions = catchAsync(async (req, res, next) => {
  const { masjidId, type, category, startDate, endDate, page, limit } = req.query;
  const { skip, limit: pageLimit, page: pageNum } = getPagination(page, limit);

  const query = { masjid: masjidId };

  if (type) query.type = type;
  if (category) query.category = category;

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }

  const [transactions, total] = await Promise.all([
    Transaction.find(query)
      .populate('collectedBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(pageLimit),
    Transaction.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: transactions,
    pagination: {
      page: pageNum,
      limit: pageLimit,
      total,
      pages: Math.ceil(total / pageLimit)
    }
  });
});

// @desc    Get transaction by ID
// @route   GET /api/v1/transactions/:id
// @access  Private
exports.getTransaction = catchAsync(async (req, res, next) => {
  const transaction = await Transaction.findById(req.params.id)
    .populate('masjid', 'name code')
    .populate('collectedBy', 'name phone');

  if (!transaction) {
    return next(new AppError('Transaction not found', 404));
  }

  res.status(200).json({
    success: true,
    data: transaction
  });
});

// @desc    Get dashboard stats
// @route   GET /api/v1/transactions/stats/:masjidId
// @access  Private
exports.getDashboardStats = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { period = 'month' } = req.query;

  const masjid = await Masjid.findById(masjidId).select('stats');
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  // Calculate date range
  const now = new Date();
  let startDate;

  switch (period) {
    case 'today':
      startDate = new Date(now.setHours(0, 0, 0, 0));
      break;
    case 'week':
      startDate = new Date(now.setDate(now.getDate() - 7));
      break;
    case 'month':
      startDate = new Date(now.setMonth(now.getMonth() - 1));
      break;
    case 'year':
      startDate = new Date(now.setFullYear(now.getFullYear() - 1));
      break;
    default:
      startDate = new Date(now.setMonth(now.getMonth() - 1));
  }

  const { summary, categoryWise } = await Transaction.getSummary(
    masjidId,
    startDate,
    new Date()
  );

  // Get recent transactions
  const recentTransactions = await Transaction.find({ masjid: masjidId })
    .sort({ createdAt: -1 })
    .limit(10)
    .select('type category amount donor.name createdAt receiptNumber');

  // Format summary
  const formattedSummary = {
    totalIncome: summary.find(s => s._id === 'credit')?.total || 0,
    totalExpense: summary.find(s => s._id === 'debit')?.total || 0,
    incomeCount: summary.find(s => s._id === 'credit')?.count || 0,
    expenseCount: summary.find(s => s._id === 'debit')?.count || 0
  };

  formattedSummary.balance = formattedSummary.totalIncome - formattedSummary.totalExpense;

  res.status(200).json({
    success: true,
    data: {
      overallStats: masjid.stats,
      periodStats: formattedSummary,
      categoryWise,
      recentTransactions,
      period
    }
  });
});

// @desc    Get monthly report
// @route   GET /api/v1/transactions/report/:masjidId
// @access  Private (Admin)
exports.getMonthlyReport = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { year, month } = req.query;

  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59);

  const transactions = await Transaction.find({
    masjid: masjidId,
    createdAt: { $gte: startDate, $lte: endDate },
    status: 'approved'
  }).sort({ createdAt: 1 });

  const { summary, categoryWise } = await Transaction.getSummary(
    masjidId,
    startDate,
    endDate
  );

  // Daily breakdown
  const dailyBreakdown = await Transaction.aggregate([
    {
      $match: {
        masjid: require('mongoose').Types.ObjectId(masjidId),
        createdAt: { $gte: startDate, $lte: endDate },
        status: 'approved'
      }
    },
    {
      $group: {
        _id: {
          day: { $dayOfMonth: '$createdAt' },
          type: '$type'
        },
        total: { $sum: '$amount' }
      }
    },
    { $sort: { '_id.day': 1 } }
  ]);

  res.status(200).json({
    success: true,
    data: {
      transactions,
      summary,
      categoryWise,
      dailyBreakdown,
      month,
      year
    }
  });
});

// @desc    Update WhatsApp status
// @route   PATCH /api/v1/transactions/:id/whatsapp
// @access  Private
exports.updateWhatsAppStatus = catchAsync(async (req, res, next) => {
  const { toGroup, toDonor } = req.body;

  const transaction = await Transaction.findByIdAndUpdate(
    req.params.id,
    { whatsappSent: { toGroup, toDonor } },
    { new: true }
  );

  if (!transaction) {
    return next(new AppError('Transaction not found', 404));
  }

  res.status(200).json({
    success: true,
    data: transaction
  });
});

// @desc    Export transactions (CSV/JSON)
// @route   GET /api/v1/transactions/export/:masjidId
// @access  Private (Admin/Sadar/Donation Manager)
exports.exportTransactions = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const {
    type,
    category,
    period,
    startDate: customStart,
    endDate: customEnd,
    format = 'csv'
  } = req.query;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  // Calculate date range based on period
  const now = new Date();
  let startDate, endDate = new Date();

  switch (period) {
    case 'today':
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
      break;
    case 'week':
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 7);
      break;
    case 'month':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
      break;
    case 'year':
      startDate = new Date(now.getFullYear(), 0, 1);
      endDate = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
      break;
    case 'custom':
      if (!customStart || !customEnd) {
        return next(new AppError('Start date and end date required for custom period', 400));
      }
      startDate = new Date(customStart);
      endDate = new Date(customEnd);
      endDate.setHours(23, 59, 59);
      break;
    default:
      // Default to all time
      startDate = new Date(0);
  }

  // Build query
  const query = {
    masjid: masjidId,
    status: 'approved',
    createdAt: { $gte: startDate, $lte: endDate }
  };

  if (type) query.type = type;
  if (category) query.category = category;

  const transactions = await Transaction.find(query)
    .populate('collectedBy', 'name')
    .sort({ createdAt: -1 });

  // Calculate totals
  const totals = {
    totalCredit: transactions.filter(t => t.type === 'credit').reduce((sum, t) => sum + t.amount, 0),
    totalDebit: transactions.filter(t => t.type === 'debit').reduce((sum, t) => sum + t.amount, 0),
    count: transactions.length
  };
  totals.balance = totals.totalCredit - totals.totalDebit;

  if (format === 'json') {
    return res.status(200).json({
      success: true,
      data: {
        masjid: { name: masjid.name, code: masjid.code },
        period: { start: startDate, end: endDate, type: period },
        totals,
        transactions
      }
    });
  }

  // Generate CSV
  const csvHeader = 'Date,Receipt No,Type,Category,Amount,Donor/Description,Payment Mode,Collected By\n';
  const csvRows = transactions.map(t => {
    const date = new Date(t.createdAt).toLocaleDateString('en-IN');
    const name = t.type === 'credit'
      ? (t.donor?.isAnonymous ? 'Anonymous' : t.donor?.name || '-')
      : (t.description || '-');
    return `${date},${t.receiptNumber || '-'},${t.type},${t.category},${t.amount},"${name}",${t.paymentMode || '-'},${t.collectedBy?.name || '-'}`;
  }).join('\n');

  const csvFooter = `\n\nSummary\nTotal Income,${totals.totalCredit}\nTotal Expense,${totals.totalDebit}\nBalance,${totals.balance}\nTotal Transactions,${totals.count}`;

  const csv = csvHeader + csvRows + csvFooter;

  // Set headers for CSV download
  const filename = `${masjid.code}_transactions_${period || 'all'}_${new Date().toISOString().split('T')[0]}.csv`;
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});
