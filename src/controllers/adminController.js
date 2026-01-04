const { User, Masjid, Transaction } = require('../models');
const catchAsync = require('../utils/catchAsync');

// @desc    Get admin dashboard stats
// @route   GET /api/v1/admin/stats
// @access  Private (Super Admin only)
exports.getStats = catchAsync(async (req, res, next) => {
  const [
    totalMasjids,
    activeMasjids,
    totalUsers,
    activeUsers,
    donationsAgg,
    pendingApprovals
  ] = await Promise.all([
    Masjid.countDocuments(),
    Masjid.countDocuments({ isActive: true }),
    User.countDocuments(),
    User.countDocuments({ isActive: true }),
    Transaction.aggregate([
      { $match: { type: 'donation', status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }
    ]),
    User.countDocuments({ 'memberships.status': 'pending' })
  ]);

  const donationStats = donationsAgg[0] || { total: 0, count: 0 };

  res.status(200).json({
    success: true,
    data: {
      totalMasjids,
      activeMasjids,
      inactiveMasjids: totalMasjids - activeMasjids,
      totalUsers,
      activeUsers,
      inactiveUsers: totalUsers - activeUsers,
      totalDonations: donationStats.count,
      totalAmount: donationStats.total,
      pendingApprovals
    }
  });
});

// @desc    Get recent activity
// @route   GET /api/v1/admin/activity
// @access  Private (Super Admin only)
exports.getRecentActivity = catchAsync(async (req, res, next) => {
  const [recentMasjids, recentUsers, recentDonations] = await Promise.all([
    Masjid.find()
      .select('name address.city address.state stats.totalMembers isActive createdAt')
      .sort('-createdAt')
      .limit(5),
    User.find()
      .select('name phone email role isActive createdAt')
      .sort('-createdAt')
      .limit(5),
    Transaction.find({ type: 'donation' })
      .select('amount donor.name masjid createdAt')
      .populate('masjid', 'name')
      .sort('-createdAt')
      .limit(5)
  ]);

  res.status(200).json({
    success: true,
    data: {
      recentMasjids,
      recentUsers,
      recentDonations
    }
  });
});

// @desc    Get all masjids for super admin (including inactive)
// @route   GET /api/v1/admin/masjids
// @access  Private (Super Admin only)
exports.getAllMasjids = catchAsync(async (req, res, next) => {
  const { search, status, page = 1, limit = 20, sort = '-createdAt' } = req.query;
  const skip = (page - 1) * limit;

  const query = {};

  if (search) {
    query.$or = [
      { name: new RegExp(search, 'i') },
      { 'address.city': new RegExp(search, 'i') },
      { code: new RegExp(search, 'i') }
    ];
  }

  if (status === 'active') {
    query.isActive = true;
  } else if (status === 'inactive') {
    query.isActive = false;
  }

  const [masjids, total] = await Promise.all([
    Masjid.find(query)
      .select('name code address.city address.state stats isActive isVerified createdAt')
      .populate('admin', 'name phone')
      .skip(skip)
      .limit(parseInt(limit))
      .sort(sort),
    Masjid.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: masjids,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / limit)
    }
  });
});
