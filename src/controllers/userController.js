const { User, Masjid } = require('../models');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getPagination } = require('../utils/helpers');

// @desc    Get all users
// @route   GET /api/v1/users
// @access  Private (Super Admin only)
exports.getUsers = catchAsync(async (req, res, next) => {
  const { search, role, page, limit, sort = '-createdAt' } = req.query;
  const { skip, limit: pageLimit, page: pageNum } = getPagination(page, limit);

  const query = {};

  // Search by name, phone, or email
  if (search) {
    query.$or = [
      { name: new RegExp(search, 'i') },
      { phone: new RegExp(search, 'i') },
      { email: new RegExp(search, 'i') }
    ];
  }

  // Filter by role
  if (role) {
    query.role = role;
  }

  const [users, total] = await Promise.all([
    User.find(query)
      .select('name phone email role isActive createdAt lastLogin memberships')
      .populate('memberships.masjid', 'name')
      .skip(skip)
      .limit(pageLimit)
      .sort(sort),
    User.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: users,
    pagination: {
      page: pageNum,
      limit: pageLimit,
      total,
      pages: Math.ceil(total / pageLimit)
    }
  });
});

// @desc    Get single user
// @route   GET /api/v1/users/:id
// @access  Private (Super Admin only)
exports.getUser = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.params.id)
    .select('-password -otp -refreshToken')
    .populate('memberships.masjid', 'name code address');

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Update user
// @route   PATCH /api/v1/users/:id
// @access  Private (Super Admin only)
exports.updateUser = catchAsync(async (req, res, next) => {
  const { name, email, role, isActive } = req.body;

  const updates = {};
  if (name !== undefined) updates.name = name;
  if (email !== undefined) updates.email = email;
  if (role !== undefined) updates.role = role;
  if (isActive !== undefined) updates.isActive = isActive;

  const user = await User.findByIdAndUpdate(
    req.params.id,
    updates,
    { new: true, runValidators: true }
  ).select('-password -otp -refreshToken');

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Delete user
// @route   DELETE /api/v1/users/:id
// @access  Private (Super Admin only)
exports.deleteUser = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  // Don't allow deleting super admins
  if (user.role === 'super_admin') {
    return next(new AppError('Cannot delete super admin users', 400));
  }

  // Remove user from all masjid member counts
  for (const membership of user.memberships) {
    if (membership.status === 'verified') {
      await Masjid.findByIdAndUpdate(membership.masjid, {
        $inc: { 'stats.totalMembers': -1 }
      });
    }
  }

  await User.findByIdAndDelete(req.params.id);

  res.status(200).json({
    success: true,
    message: 'User deleted successfully'
  });
});

// @desc    Toggle user active status
// @route   PATCH /api/v1/users/:id/toggle-active
// @access  Private (Super Admin only)
exports.toggleUserActive = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  // Don't allow deactivating super admins
  if (user.role === 'super_admin' && user.isActive) {
    return next(new AppError('Cannot deactivate super admin users', 400));
  }

  user.isActive = !user.isActive;
  await user.save();

  res.status(200).json({
    success: true,
    message: `User ${user.isActive ? 'activated' : 'deactivated'} successfully`,
    data: { isActive: user.isActive }
  });
});
