const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { User, Masjid } = require('../models');
const { sendOTP, verifyOTP } = require('../services/otpService');
const emailService = require('../services/emailService');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const logger = require('../utils/logger');

// @desc    Send OTP for login/registration
// @route   POST /api/v1/auth/send-otp
// @access  Public
exports.sendOTPHandler = catchAsync(async (req, res, next) => {
  const { phone } = req.body;

  // Send OTP
  const { otp, expiresAt } = await sendOTP(phone);

  // Find or create user
  let user = await User.findOne({ phone });

  if (!user) {
    user = new User({ phone, name: 'New User' });
  }

  // Store OTP in user document
  user.otp = { code: otp, expiresAt };
  await user.save();

  // In development mode, return OTP for testing
  const response = {
    success: true,
    message: 'OTP sent successfully',
    isNewUser: !user.name || user.name === 'New User'
  };

  // Only include OTP in development mode
  if (process.env.NODE_ENV === 'development') {
    response.devOtp = otp;
  }

  res.status(200).json(response);
});

// @desc    Verify OTP and login/register
// @route   POST /api/v1/auth/verify-otp
// @access  Public
exports.verifyOTPHandler = catchAsync(async (req, res, next) => {
  const { phone, otp, name } = req.body;

  const user = await User.findOne({ phone });

  if (!user) {
    return next(new AppError('User not found. Please request OTP first.', 404));
  }

  // Verify OTP
  const verification = verifyOTP(user.otp?.code, otp, user.otp?.expiresAt);

  if (!verification.valid) {
    return next(new AppError(verification.message, 400));
  }

  // Update name if provided (for new users)
  if (name && (!user.name || user.name === 'New User')) {
    user.name = name;
  }

  // Clear OTP
  user.otp = undefined;
  user.lastLogin = new Date();

  // Generate tokens
  const accessToken = user.generateAuthToken();
  const refreshToken = user.generateRefreshToken();

  await user.save();

  // Check if user is super admin (first time setup)
  if (user.phone === process.env.SUPER_ADMIN_PHONE && user.role !== 'super_admin') {
    user.role = 'super_admin';
    await user.save();
  }

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        role: user.role,
        languagePreference: user.languagePreference,
        memberships: user.memberships
      },
      accessToken,
      refreshToken
    }
  });
});

// @desc    Refresh access token
// @route   POST /api/v1/auth/refresh-token
// @access  Public
exports.refreshToken = catchAsync(async (req, res, next) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return next(new AppError('Refresh token is required', 400));
  }

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    const user = await User.findById(decoded.id);

    if (!user || user.refreshToken !== refreshToken) {
      return next(new AppError('Invalid refresh token', 401));
    }

    // Generate new tokens
    const newAccessToken = user.generateAuthToken();
    const newRefreshToken = user.generateRefreshToken();

    await user.save();

    res.status(200).json({
      success: true,
      data: {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken
      }
    });
  } catch (error) {
    return next(new AppError('Invalid or expired refresh token', 401));
  }
});

// @desc    Logout user
// @route   POST /api/v1/auth/logout
// @access  Private
exports.logout = catchAsync(async (req, res, next) => {
  await User.findByIdAndUpdate(req.user._id, { refreshToken: null });

  res.status(200).json({
    success: true,
    message: 'Logged out successfully'
  });
});

// @desc    Get current user
// @route   GET /api/v1/auth/me
// @access  Private
exports.getMe = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user._id)
    .populate('memberships.masjid', 'name code address.city');

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Update user profile
// @route   PATCH /api/v1/auth/profile
// @access  Private
exports.updateProfile = catchAsync(async (req, res, next) => {
  const allowedFields = ['name', 'email', 'languagePreference'];
  const updates = {};

  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  });

  const user = await User.findByIdAndUpdate(
    req.user._id,
    updates,
    { new: true, runValidators: true }
  );

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Update push token
// @route   PATCH /api/v1/auth/push-token
// @access  Private
exports.updatePushToken = catchAsync(async (req, res, next) => {
  const { pushToken } = req.body;

  await User.findByIdAndUpdate(req.user._id, { pushToken });

  res.status(200).json({
    success: true,
    message: 'Push token updated successfully'
  });
});

// @desc    Register with email and password
// @route   POST /api/v1/auth/register
// @access  Public
exports.register = catchAsync(async (req, res, next) => {
  const { name, email, phone, password } = req.body;

  // Check if user already exists
  const existingUser = await User.findOne({
    $or: [
      { email: email?.toLowerCase() },
      { phone }
    ].filter(Boolean)
  });

  if (existingUser) {
    if (existingUser.email === email?.toLowerCase()) {
      return next(new AppError('Email already registered', 400));
    }
    if (existingUser.phone === phone) {
      return next(new AppError('Phone number already registered', 400));
    }
  }

  // Create user
  const user = await User.create({
    name,
    email: email?.toLowerCase(),
    phone,
    password,
    authMethod: 'email'
  });

  // Generate tokens
  const accessToken = user.generateAuthToken();
  const refreshToken = user.generateRefreshToken();
  await user.save();

  // Send welcome email
  if (email) {
    try {
      await emailService.sendWelcomeEmail(email, name);
    } catch (err) {
      logger.error('Failed to send welcome email:', err.message);
    }
  }

  res.status(201).json({
    success: true,
    message: 'Registration successful',
    data: {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        authMethod: user.authMethod,
        memberships: user.memberships
      },
      accessToken,
      refreshToken
    }
  });
});

// @desc    Login with email/phone and password
// @route   POST /api/v1/auth/login
// @access  Public
exports.login = catchAsync(async (req, res, next) => {
  const { identifier, password } = req.body;

  if (!identifier || !password) {
    return next(new AppError('Please provide email/phone and password', 400));
  }

  // Find user by email or phone
  const user = await User.findOne({
    $or: [
      { email: identifier.toLowerCase() },
      { phone: identifier }
    ]
  }).select('+password');

  if (!user) {
    return next(new AppError('Invalid credentials', 401));
  }

  // Check if user has password set
  if (!user.password) {
    return next(new AppError('Please login with OTP. Password not set.', 400));
  }

  // Verify password
  const isPasswordCorrect = await user.comparePassword(password);
  if (!isPasswordCorrect) {
    return next(new AppError('Invalid credentials', 401));
  }

  // Check if user is active
  if (!user.isActive) {
    return next(new AppError('Your account has been deactivated', 401));
  }

  // Update last login
  user.lastLogin = new Date();

  // Generate tokens
  const accessToken = user.generateAuthToken();
  const refreshToken = user.generateRefreshToken();
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        authMethod: user.authMethod,
        languagePreference: user.languagePreference,
        memberships: user.memberships
      },
      accessToken,
      refreshToken
    }
  });
});

// @desc    Forgot password - send reset email
// @route   POST /api/v1/auth/forgot-password
// @access  Public
exports.forgotPassword = catchAsync(async (req, res, next) => {
  const { email } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() });

  if (!user) {
    return next(new AppError('No user found with this email', 404));
  }

  // Generate reset token
  const resetToken = user.createPasswordResetToken();
  await user.save({ validateBeforeSave: false });

  try {
    await emailService.sendPasswordResetEmail(email, user.name, resetToken);

    res.status(200).json({
      success: true,
      message: 'Password reset link sent to email'
    });
  } catch (err) {
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save({ validateBeforeSave: false });

    logger.error('Password reset email failed:', err.message);
    return next(new AppError('Failed to send email. Please try again.', 500));
  }
});

// @desc    Reset password with token
// @route   POST /api/v1/auth/reset-password
// @access  Public
exports.resetPassword = catchAsync(async (req, res, next) => {
  const { token, password } = req.body;

  // Hash token to compare with stored hash
  const hashedToken = crypto
    .createHash('sha256')
    .update(token)
    .digest('hex');

  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() }
  });

  if (!user) {
    return next(new AppError('Invalid or expired reset token', 400));
  }

  // Set new password
  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  user.authMethod = user.authMethod === 'otp' ? 'both' : user.authMethod;
  await user.save();

  // Generate new tokens
  const accessToken = user.generateAuthToken();
  const refreshToken = user.generateRefreshToken();
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password reset successful',
    data: {
      accessToken,
      refreshToken
    }
  });
});

// @desc    Change password (authenticated)
// @route   PATCH /api/v1/auth/change-password
// @access  Private
exports.changePassword = catchAsync(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');

  // If user has password, verify current password
  if (user.password) {
    const isPasswordCorrect = await user.comparePassword(currentPassword);
    if (!isPasswordCorrect) {
      return next(new AppError('Current password is incorrect', 401));
    }
  }

  // Set new password
  user.password = newPassword;
  user.authMethod = user.authMethod === 'otp' ? 'both' : user.authMethod;
  await user.save();

  // Generate new tokens (invalidate old ones)
  const accessToken = user.generateAuthToken();
  const refreshToken = user.generateRefreshToken();
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password changed successfully',
    data: {
      accessToken,
      refreshToken
    }
  });
});

// @desc    Register a new Masjid with admin account
// @route   POST /api/v1/auth/register-masjid
// @access  Public
exports.registerMasjid = catchAsync(async (req, res, next) => {
  const {
    masjidName,
    street,
    city,
    state,
    pincode,
    phone,
    email,
    password,
    adminName,
    adminPhone,
    coordinates
  } = req.body;

  // Check if email already exists for masjid
  const existingMasjid = await Masjid.findOne({ loginEmail: email?.toLowerCase() });
  if (existingMasjid) {
    return next(new AppError('A masjid with this email already exists', 400));
  }

  // Check if admin phone already exists
  let adminUser = await User.findOne({ phone: adminPhone });

  if (!adminUser) {
    // Create admin user
    adminUser = await User.create({
      name: adminName,
      phone: adminPhone,
      email: email?.toLowerCase(),
      password,
      authMethod: 'email',
      accountType: 'masjid_admin'
    });
  } else {
    // User exists - update their account type
    adminUser.accountType = 'masjid_admin';
    if (!adminUser.password) {
      adminUser.password = password;
      adminUser.authMethod = 'both';
    }
    await adminUser.save();
  }

  // Create masjid
  const masjid = await Masjid.create({
    name: masjidName,
    address: {
      street,
      city,
      state,
      pincode
    },
    location: coordinates ? {
      type: 'Point',
      coordinates: [coordinates.longitude, coordinates.latitude]
    } : undefined,
    admin: adminUser._id,
    loginEmail: email?.toLowerCase(),
    loginPassword: password,
    settings: {
      allowPublicDonations: true,
      defaultReceiptLanguage: 'hi'
    }
  });

  // Update admin user's primary masjid and membership
  adminUser.primaryMasjid = masjid._id;
  adminUser.memberships.push({
    masjid: masjid._id,
    role: 'admin',
    status: 'verified',
    isVoter: true,
    joinedAt: new Date()
  });
  await adminUser.save();

  // Generate tokens
  const accessToken = adminUser.generateAuthToken();
  const refreshToken = adminUser.generateRefreshToken();
  await adminUser.save();

  // Send welcome email
  if (email) {
    try {
      await emailService.sendWelcomeEmail(email, adminName);
    } catch (err) {
      logger.error('Failed to send welcome email:', err.message);
    }
  }

  res.status(201).json({
    success: true,
    message: 'Masjid registered successfully',
    data: {
      masjid: {
        _id: masjid._id,
        id: masjid._id,
        name: masjid.name,
        code: masjid.code,
        address: masjid.address
      },
      user: {
        id: adminUser._id,
        name: adminUser.name,
        phone: adminUser.phone,
        email: adminUser.email,
        role: adminUser.role,
        accountType: adminUser.accountType,
        memberships: adminUser.memberships
      },
      accessToken,
      refreshToken
    }
  });
});

// @desc    Register a new Masjid without auto-login
// @route   POST /api/v1/auth/register-masjid-only
// @access  Public
exports.registerMasjidOnly = catchAsync(async (req, res, next) => {
  const {
    masjidName,
    street,
    city,
    state,
    pincode,
    phone,
    email,
    password,
    description,
    coordinates
  } = req.body;

  // Check if email already exists for masjid
  const existingMasjid = await Masjid.findOne({ loginEmail: email?.toLowerCase() });
  if (existingMasjid) {
    return next(new AppError('A masjid with this email already exists', 400));
  }

  // Build masjid data
  const masjidData = {
    name: masjidName,
    description,
    address: {
      street,
      city,
      state,
      pincode
    },
    phone,
    loginEmail: email?.toLowerCase(),
    loginPassword: password,
    settings: {
      allowPublicDonations: true,
      defaultReceiptLanguage: 'hi'
    }
  };

  // Add location if coordinates provided
  if (coordinates && coordinates.latitude && coordinates.longitude) {
    masjidData.location = {
      type: 'Point',
      coordinates: [coordinates.longitude, coordinates.latitude] // GeoJSON format: [lng, lat]
    };
  }

  // Create masjid (without admin user - will be set up after login)
  const masjid = await Masjid.create(masjidData);

  // Send confirmation email
  if (email) {
    try {
      await emailService.sendWelcomeEmail(email, masjidName);
    } catch (err) {
      logger.error('Failed to send welcome email:', err.message);
    }
  }

  res.status(201).json({
    success: true,
    message: 'Masjid registered successfully',
    data: {
      masjid: {
        _id: masjid._id,
        id: masjid._id,
        name: masjid.name,
        code: masjid.code,
        address: masjid.address
      }
    }
  });
});

// @desc    Login as Masjid (using code+password OR email+password)
// @route   POST /api/v1/auth/login-masjid
// @access  Public
exports.loginMasjid = catchAsync(async (req, res, next) => {
  const { identifier, password } = req.body;

  if (!identifier || !password) {
    return next(new AppError('Please provide masjid code/email and password', 400));
  }

  // Find masjid by code or email
  const masjid = await Masjid.findOne({
    $or: [
      { code: identifier.toUpperCase() },
      { loginEmail: identifier.toLowerCase() }
    ]
  }).select('+loginPassword');

  if (!masjid) {
    return next(new AppError('Invalid credentials', 401));
  }

  // Check if masjid has password set
  if (!masjid.loginPassword) {
    return next(new AppError('Masjid login not configured. Please contact support.', 400));
  }

  // Verify password
  const isPasswordCorrect = await masjid.comparePassword(password);
  if (!isPasswordCorrect) {
    return next(new AppError('Invalid credentials', 401));
  }

  // Check if masjid is active
  if (!masjid.isActive) {
    return next(new AppError('This masjid has been deactivated', 401));
  }

  // Get or create admin user for this masjid
  let adminUser = await User.findById(masjid.admin);

  // If no admin user exists (masjid registered with registerMasjidOnly)
  // Create a masjid admin user
  if (!adminUser) {
    adminUser = await User.create({
      name: `${masjid.name} Admin`,
      email: masjid.loginEmail,
      password: password, // Use the same password as masjid
      authMethod: 'email',
      accountType: 'masjid_admin',
      primaryMasjid: masjid._id,
      memberships: [{
        masjid: masjid._id,
        role: 'admin',
        status: 'verified',
        isVoter: true,
        joinedAt: new Date()
      }]
    });

    // Update masjid with admin reference
    masjid.admin = adminUser._id;
    await masjid.save();
  } else {
    // Ensure admin user has admin membership for this masjid
    const existingMembership = adminUser.memberships.find(
      m => m.masjid.toString() === masjid._id.toString()
    );

    if (!existingMembership) {
      // Add admin membership if it doesn't exist
      adminUser.memberships.push({
        masjid: masjid._id,
        role: 'admin',
        status: 'verified',
        isVoter: true,
        joinedAt: new Date()
      });
    } else if (existingMembership.role !== 'admin' || existingMembership.status !== 'verified') {
      // Update existing membership to admin role with verified status
      existingMembership.role = 'admin';
      existingMembership.status = 'verified';
    }

    // Set accountType and primaryMasjid if not set
    if (!adminUser.accountType) {
      adminUser.accountType = 'masjid_admin';
    }
    if (!adminUser.primaryMasjid) {
      adminUser.primaryMasjid = masjid._id;
    }
  }

  // Update last login
  adminUser.lastLogin = new Date();

  // Generate tokens
  const accessToken = adminUser.generateAuthToken();
  const refreshToken = adminUser.generateRefreshToken();
  await adminUser.save();

  // Check if masjid needs profile completion (no sadar set)
  const needsProfileCompletion = !masjid.currentSadar || !masjid.currentSadar.user;

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      masjid: {
        _id: masjid._id,
        id: masjid._id,
        name: masjid.name,
        code: masjid.code,
        address: masjid.address,
        currentSadar: masjid.currentSadar,
        needsProfileCompletion
      },
      user: {
        id: adminUser._id,
        name: adminUser.name,
        phone: adminUser.phone,
        email: adminUser.email,
        role: adminUser.role,
        accountType: adminUser.accountType,
        languagePreference: adminUser.languagePreference,
        memberships: adminUser.memberships
      },
      accessToken,
      refreshToken
    }
  });
});
