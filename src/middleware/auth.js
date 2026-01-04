const jwt = require('jsonwebtoken');
const { User } = require('../models');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { PERMISSIONS, hasRolePermission, hasAnyPermission } = require('../config/permissions');

// Protect routes - verify JWT token
exports.protect = catchAsync(async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(new AppError('You are not logged in. Please log in to access.', 401));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select('-otp -refreshToken');
    if (!user) {
      return next(new AppError('The user belonging to this token no longer exists.', 401));
    }

    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated.', 401));
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new AppError('Your token has expired. Please log in again.', 401));
    }
    return next(new AppError('Invalid token. Please log in again.', 401));
  }
});

// Restrict to certain roles
exports.restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }
    next();
  };
};

// Check if user is admin or sadar of specific masjid
exports.isMasjidAdmin = catchAsync(async (req, res, next) => {
  const masjidId = req.params.masjidId || req.body.masjidId;

  if (!masjidId) {
    return next(new AppError('Masjid ID is required.', 400));
  }

  if (req.user.role === 'super_admin') {
    return next();
  }

  // Check if admin or sadar
  const membership = req.user.memberships.find(
    m => m.masjid.toString() === masjidId.toString()
  );

  if (!membership || !['admin', 'sadar'].includes(membership.role) || membership.status !== 'verified') {
    return next(new AppError('You are not an admin or sadar of this masjid.', 403));
  }

  next();
});

// Check if user is member of specific masjid
exports.isMasjidMember = catchAsync(async (req, res, next) => {
  const masjidId = req.params.masjidId || req.body.masjidId;

  if (!masjidId) {
    return next(new AppError('Masjid ID is required.', 400));
  }

  if (req.user.role === 'super_admin') {
    return next();
  }

  if (!req.user.isMemberOf(masjidId)) {
    return next(new AppError('You are not a member of this masjid.', 403));
  }

  next();
});

// Check if user can collect donations (admin, sadar or collector)
exports.canCollect = catchAsync(async (req, res, next) => {
  const masjidId = req.params.masjidId || req.body.masjidId;

  if (!masjidId) {
    return next(new AppError('Masjid ID is required.', 400));
  }

  if (req.user.role === 'super_admin') {
    return next();
  }

  const membership = req.user.memberships.find(
    m => m.masjid.toString() === masjidId.toString()
  );

  if (!membership || !['admin', 'sadar', 'collector'].includes(membership.role) || membership.status !== 'verified') {
    return next(new AppError('You do not have permission to collect donations.', 403));
  }

  next();
});

// Check if user is admin, sadar, or collector of specific masjid (can manage inventory)
exports.isMasjidCollector = catchAsync(async (req, res, next) => {
  const masjidId = req.params.masjidId || req.body.masjidId;

  if (!masjidId) {
    return next(new AppError('Masjid ID is required.', 400));
  }

  if (req.user.role === 'super_admin') {
    return next();
  }

  const membership = req.user.memberships.find(
    m => m.masjid.toString() === masjidId.toString()
  );

  if (!membership || !['admin', 'sadar', 'collector'].includes(membership.role) || membership.status !== 'verified') {
    return next(new AppError('You do not have permission to manage inventory.', 403));
  }

  next();
});

// Check if user can vote in election
exports.canVote = catchAsync(async (req, res, next) => {
  const masjidId = req.params.masjidId || req.body.masjidId;

  if (!masjidId) {
    return next(new AppError('Masjid ID is required.', 400));
  }

  if (!req.user.canVoteIn(masjidId)) {
    return next(new AppError('You are not eligible to vote in this masjid.', 403));
  }

  next();
});

/**
 * Check if user has specific permission(s) for a masjid
 * @param {...string} permissions - One or more permissions to check
 * @returns {Function} Express middleware
 *
 * Usage:
 * router.post('/donations', hasPermission(PERMISSIONS.COLLECT_DONATIONS), controller)
 * router.get('/reports', hasPermission(PERMISSIONS.VIEW_REPORTS, PERMISSIONS.VIEW_DONATIONS), controller)
 */
exports.hasPermission = (...permissions) => {
  return catchAsync(async (req, res, next) => {
    const masjidId = req.params.masjidId || req.body.masjidId;

    if (!masjidId) {
      return next(new AppError('Masjid ID is required.', 400));
    }

    // Super admin has all permissions
    if (req.user.role === 'super_admin') {
      return next();
    }

    // Find user's membership in this masjid
    const membership = req.user.memberships.find(
      m => m.masjid.toString() === masjidId.toString() && m.status === 'verified'
    );

    if (!membership) {
      return next(new AppError('You are not a verified member of this masjid.', 403));
    }

    // Check if user's role has any of the required permissions
    const hasAccess = hasAnyPermission(membership.role, permissions);

    if (!hasAccess) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }

    // Attach membership info to request for use in controllers
    req.membership = membership;
    next();
  });
};

/**
 * Check if user has ALL specified permissions for a masjid
 * @param {...string} permissions - Permissions that ALL must be present
 * @returns {Function} Express middleware
 */
exports.hasAllPermissions = (...permissions) => {
  return catchAsync(async (req, res, next) => {
    const masjidId = req.params.masjidId || req.body.masjidId;

    if (!masjidId) {
      return next(new AppError('Masjid ID is required.', 400));
    }

    // Super admin has all permissions
    if (req.user.role === 'super_admin') {
      return next();
    }

    // Find user's membership in this masjid
    const membership = req.user.memberships.find(
      m => m.masjid.toString() === masjidId.toString() && m.status === 'verified'
    );

    if (!membership) {
      return next(new AppError('You are not a verified member of this masjid.', 403));
    }

    // Check if user's role has ALL the required permissions
    const hasAllAccess = permissions.every(permission =>
      hasRolePermission(membership.role, permission)
    );

    if (!hasAllAccess) {
      return next(new AppError('You do not have all required permissions.', 403));
    }

    req.membership = membership;
    next();
  });
};

/**
 * Check if user has a specific role in a masjid
 * @param {...string} roles - One or more roles to check
 * @returns {Function} Express middleware
 */
exports.hasMasjidRole = (...roles) => {
  return catchAsync(async (req, res, next) => {
    const masjidId = req.params.masjidId || req.body.masjidId;

    if (!masjidId) {
      return next(new AppError('Masjid ID is required.', 400));
    }

    // Super admin has all roles
    if (req.user.role === 'super_admin') {
      return next();
    }

    // Find user's membership in this masjid
    const membership = req.user.memberships.find(
      m => m.masjid.toString() === masjidId.toString() && m.status === 'verified'
    );

    if (!membership) {
      return next(new AppError('You are not a verified member of this masjid.', 403));
    }

    // Check if user's role is one of the allowed roles
    if (!roles.includes(membership.role)) {
      return next(new AppError('You do not have the required role.', 403));
    }

    req.membership = membership;
    next();
  });
};

// Export PERMISSIONS for use in routes
exports.PERMISSIONS = PERMISSIONS;
