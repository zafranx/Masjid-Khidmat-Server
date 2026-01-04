const { User, Masjid, SalaryPayment } = require('../models');
const emailService = require('../services/emailService');
const { generateWhatsAppURL } = require('../services/whatsappService');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const logger = require('../utils/logger');

// Helper function to calculate tenure end date
const calculateTenureEndDate = (startDate, duration) => {
  const endDate = new Date(startDate);
  switch (duration) {
    case '1_year':
      endDate.setFullYear(endDate.getFullYear() + 1);
      break;
    case '2_years':
      endDate.setFullYear(endDate.getFullYear() + 2);
      break;
    case '5_years':
      endDate.setFullYear(endDate.getFullYear() + 5);
      break;
    default:
      endDate.setFullYear(endDate.getFullYear() + 1);
  }
  return endDate;
};

// @desc    Get all members of a masjid
// @route   GET /api/v1/masjids/:masjidId/members
// @access  Private (Admin only)
exports.getMembers = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { role, status, search, page = 1, limit = 20 } = req.query;

  // Build query
  const query = {
    'memberships.masjid': masjidId
  };

  // Find users with membership in this masjid
  let users = await User.find(query)
    .select('name phone email avatar memberships createdAt lastLogin')
    .sort({ createdAt: -1 });

  // Filter by role and status (in-memory since memberships is embedded)
  users = users.map(user => {
    const membership = user.memberships.find(
      m => m.masjid.toString() === masjidId
    );
    return {
      _id: user._id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      avatar: user.avatar,
      role: membership?.role,
      status: membership?.status,
      isVoter: membership?.isVoter,
      joinedAt: membership?.joinedAt,
      lastLogin: user.lastLogin
    };
  });

  // Apply filters
  if (role) {
    users = users.filter(u => u.role === role);
  }
  if (status) {
    users = users.filter(u => u.status === status);
  }
  if (search) {
    const searchLower = search.toLowerCase();
    users = users.filter(u =>
      u.name?.toLowerCase().includes(searchLower) ||
      u.phone?.includes(search) ||
      u.email?.toLowerCase().includes(searchLower)
    );
  }

  // Pagination
  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  const total = users.length;
  users = users.slice(startIndex, endIndex);

  res.status(200).json({
    success: true,
    count: users.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / limit),
    data: users
  });
});

// @desc    Create a new member for masjid
// @route   POST /api/v1/masjids/:masjidId/members
// @access  Private (Admin only)
exports.createMember = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { name, phone, email, role = 'member', isVoter = false, sendCredentials = 'none' } = req.body;

  // Get masjid details
  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  // Check if user already exists
  let user = await User.findOne({
    $or: [
      { phone },
      { email: email?.toLowerCase() }
    ].filter(Boolean)
  });

  let tempPassword = null;
  let isNewUser = false;

  if (user) {
    // Check if already a member of this masjid
    const existingMembership = user.memberships.find(
      m => m.masjid.toString() === masjidId
    );
    if (existingMembership) {
      return next(new AppError('User is already a member of this masjid', 400));
    }

    // Add membership to existing user
    user.memberships.push({
      masjid: masjidId,
      role,
      status: 'verified',
      isVoter,
      joinedAt: new Date()
    });
  } else {
    // Create new user
    isNewUser = true;
    tempPassword = User.generateTempPassword();

    user = new User({
      name,
      phone,
      email: email?.toLowerCase(),
      password: tempPassword,
      authMethod: 'email',
      createdBy: req.user._id,
      memberships: [{
        masjid: masjidId,
        role,
        status: 'verified',
        isVoter,
        joinedAt: new Date()
      }]
    });
  }

  await user.save();

  // Update masjid stats
  await Masjid.findByIdAndUpdate(masjidId, {
    $inc: { 'stats.totalMembers': 1 }
  });

  // Send credentials if requested
  const roleLabels = {
    admin: 'Administrator',
    collector: 'Donation Collector',
    inventory_manager: 'Inventory Manager',
    expense_manager: 'Expense Manager',
    donation_manager: 'Donation Manager',
    member: 'Member'
  };

  let credentialsSent = { email: false, whatsapp: false };

  if (isNewUser && tempPassword) {
    // Send via email
    if ((sendCredentials === 'email' || sendCredentials === 'both') && email) {
      try {
        await emailService.sendCredentialsEmail(
          email,
          name,
          email,
          tempPassword,
          masjid.name,
          role
        );
        credentialsSent.email = true;
      } catch (err) {
        logger.error('Failed to send credentials email:', err.message);
      }
    }

    // Generate WhatsApp URL for credentials
    if ((sendCredentials === 'whatsapp' || sendCredentials === 'both') && phone) {
      const message = `Assalamu Alaikum ${name}!\n\nYou have been added to ${masjid.name} as ${roleLabels[role]}.\n\nYour login credentials:\nEmail: ${email || 'Not set'}\nPassword: ${tempPassword}\n\nPlease change your password after first login.\n\nDownload Masjid Khidmat app to get started!`;
      credentialsSent.whatsapp = true;
      credentialsSent.whatsappUrl = generateWhatsAppURL(message, phone);
    }
  }

  res.status(201).json({
    success: true,
    message: 'Member created successfully',
    data: {
      user: {
        _id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        role,
        status: 'verified',
        isVoter
      },
      isNewUser,
      tempPassword: isNewUser ? tempPassword : null,
      credentialsSent
    }
  });
});

// @desc    Update member role/status
// @route   PATCH /api/v1/masjids/:masjidId/members/:userId
// @access  Private (Admin only)
exports.updateMember = catchAsync(async (req, res, next) => {
  const { masjidId, userId } = req.params;
  const { role, status, isVoter } = req.body;

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const membershipIndex = user.memberships.findIndex(
    m => m.masjid.toString() === masjidId
  );

  if (membershipIndex === -1) {
    return next(new AppError('User is not a member of this masjid', 400));
  }

  // Prevent changing own role if admin
  if (userId === req.user._id.toString() && role && role !== 'admin') {
    return next(new AppError('Cannot change your own admin role', 400));
  }

  // Update membership fields
  if (role !== undefined) user.memberships[membershipIndex].role = role;
  if (status !== undefined) user.memberships[membershipIndex].status = status;
  if (isVoter !== undefined) user.memberships[membershipIndex].isVoter = isVoter;

  await user.save();

  res.status(200).json({
    success: true,
    message: 'Member updated successfully',
    data: {
      _id: user._id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.memberships[membershipIndex].role,
      status: user.memberships[membershipIndex].status,
      isVoter: user.memberships[membershipIndex].isVoter
    }
  });
});

// @desc    Remove member from masjid
// @route   DELETE /api/v1/masjids/:masjidId/members/:userId
// @access  Private (Admin only)
exports.removeMember = catchAsync(async (req, res, next) => {
  const { masjidId, userId } = req.params;

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const membershipIndex = user.memberships.findIndex(
    m => m.masjid.toString() === masjidId
  );

  if (membershipIndex === -1) {
    return next(new AppError('User is not a member of this masjid', 400));
  }

  // Prevent self-removal for admins
  if (userId === req.user._id.toString()) {
    return next(new AppError('Cannot remove yourself from the masjid', 400));
  }

  // Prevent removing the only admin
  const membership = user.memberships[membershipIndex];
  if (membership.role === 'admin') {
    const adminCount = await User.countDocuments({
      'memberships.masjid': masjidId,
      'memberships.role': 'admin',
      'memberships.status': 'verified'
    });
    if (adminCount <= 1) {
      return next(new AppError('Cannot remove the only admin', 400));
    }
  }

  // Remove membership
  user.memberships.splice(membershipIndex, 1);
  await user.save();

  // Update masjid stats
  await Masjid.findByIdAndUpdate(masjidId, {
    $inc: { 'stats.totalMembers': -1 }
  });

  res.status(200).json({
    success: true,
    message: 'Member removed successfully'
  });
});

// @desc    Resend credentials to member
// @route   POST /api/v1/masjids/:masjidId/members/:userId/resend-credentials
// @access  Private (Admin only)
exports.resendCredentials = catchAsync(async (req, res, next) => {
  const { masjidId, userId } = req.params;
  const { method = 'both' } = req.body; // 'email', 'whatsapp', or 'both'

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const membership = user.memberships.find(
    m => m.masjid.toString() === masjidId
  );

  if (!membership) {
    return next(new AppError('User is not a member of this masjid', 400));
  }

  const masjid = await Masjid.findById(masjidId);

  // Generate new temporary password
  const tempPassword = User.generateTempPassword();
  user.password = tempPassword;
  await user.save();

  const roleLabels = {
    admin: 'Administrator',
    collector: 'Donation Collector',
    inventory_manager: 'Inventory Manager',
    expense_manager: 'Expense Manager',
    donation_manager: 'Donation Manager',
    member: 'Member'
  };

  let credentialsSent = { email: false, whatsapp: false };

  // Send via email
  if ((method === 'email' || method === 'both') && user.email) {
    try {
      await emailService.sendCredentialsEmail(
        user.email,
        user.name,
        user.email,
        tempPassword,
        masjid.name,
        membership.role
      );
      credentialsSent.email = true;
    } catch (err) {
      logger.error('Failed to send credentials email:', err.message);
    }
  }

  // Generate WhatsApp URL
  if ((method === 'whatsapp' || method === 'both') && user.phone) {
    const message = `Assalamu Alaikum ${user.name}!\n\nYour new login credentials for ${masjid.name}:\n\nEmail: ${user.email || 'Not set'}\nPassword: ${tempPassword}\n\nPlease change your password after login.`;
    credentialsSent.whatsapp = true;
    credentialsSent.whatsappUrl = generateWhatsAppURL(message, user.phone);
  }

  res.status(200).json({
    success: true,
    message: 'Credentials reset successfully',
    data: {
      tempPassword,
      credentialsSent
    }
  });
});

// @desc    Get member statistics
// @route   GET /api/v1/masjids/:masjidId/members/stats
// @access  Private (Admin only)
exports.getMemberStats = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  const users = await User.find({
    'memberships.masjid': masjidId,
    'memberships.status': 'verified'
  });

  const stats = {
    total: 0,
    byRole: {
      admin: 0,
      collector: 0,
      inventory_manager: 0,
      expense_manager: 0,
      donation_manager: 0,
      member: 0
    },
    voters: 0,
    pending: 0
  };

  users.forEach(user => {
    const membership = user.memberships.find(
      m => m.masjid.toString() === masjidId
    );
    if (membership) {
      if (membership.status === 'verified') {
        stats.total++;
        stats.byRole[membership.role] = (stats.byRole[membership.role] || 0) + 1;
        if (membership.isVoter) stats.voters++;
      } else if (membership.status === 'pending') {
        stats.pending++;
      }
    }
  });

  res.status(200).json({
    success: true,
    data: stats
  });
});

// @desc    Create or update Sadar (auto-demotes previous Sadar)
// @route   POST /api/v1/masjids/:masjidId/sadar
// @access  Private (Admin/Sadar only)
exports.createSadar = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const {
    name,
    phone,
    email,
    tenureDuration = '1_year',
    tenureStart = new Date(),
    sendCredentials = 'none'
  } = req.body;

  // Get masjid
  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  // Find or create user
  let user = await User.findOne({
    $or: [
      { phone },
      { email: email?.toLowerCase() }
    ].filter(Boolean)
  });

  let tempPassword = null;
  let isNewUser = false;

  // Calculate tenure dates
  const startDate = new Date(tenureStart);
  const endDate = calculateTenureEndDate(startDate, tenureDuration);

  if (user) {
    // Check if this user is already a member
    const existingMembership = user.memberships.find(
      m => m.masjid.toString() === masjidId
    );

    if (existingMembership) {
      // User is already a member, update their role to sadar
      existingMembership.role = 'sadar';
      existingMembership.tenureStart = startDate;
      existingMembership.tenureEnd = endDate;
      existingMembership.tenureDuration = tenureDuration;
      existingMembership.status = 'verified';
    } else {
      // Add new membership as sadar
      user.memberships.push({
        masjid: masjidId,
        role: 'sadar',
        status: 'verified',
        isVoter: true,
        joinedAt: new Date(),
        tenureStart: startDate,
        tenureEnd: endDate,
        tenureDuration
      });
    }
  } else {
    // Create new user
    isNewUser = true;
    tempPassword = User.generateTempPassword();

    user = new User({
      name,
      phone,
      email: email?.toLowerCase(),
      password: tempPassword,
      authMethod: 'email',
      accountType: 'staff',
      createdBy: req.user._id,
      memberships: [{
        masjid: masjidId,
        role: 'sadar',
        status: 'verified',
        isVoter: true,
        joinedAt: new Date(),
        tenureStart: startDate,
        tenureEnd: endDate,
        tenureDuration
      }]
    });
  }

  // Demote previous Sadar to member
  if (masjid.currentSadar?.user) {
    const previousSadar = await User.findById(masjid.currentSadar.user);
    if (previousSadar && previousSadar._id.toString() !== user._id?.toString()) {
      const prevMembership = previousSadar.memberships.find(
        m => m.masjid.toString() === masjidId && m.role === 'sadar'
      );
      if (prevMembership) {
        prevMembership.role = 'member';
        prevMembership.tenureStart = null;
        prevMembership.tenureEnd = null;
        prevMembership.tenureDuration = null;
        await previousSadar.save();
        logger.info(`Previous Sadar ${previousSadar.name} demoted to member`);
      }
    }
  }

  await user.save();

  // Update masjid's current Sadar reference
  masjid.currentSadar = {
    user: user._id,
    name: user.name,
    phone: user.phone,
    tenureStart: startDate,
    tenureEnd: endDate,
    tenureDuration
  };
  await masjid.save();

  // Send credentials if requested
  let credentialsSent = { email: false, whatsapp: false };

  if (isNewUser && tempPassword) {
    if ((sendCredentials === 'email' || sendCredentials === 'both') && email) {
      try {
        await emailService.sendCredentialsEmail(
          email,
          name,
          email,
          tempPassword,
          masjid.name,
          'sadar'
        );
        credentialsSent.email = true;
      } catch (err) {
        logger.error('Failed to send credentials email:', err.message);
      }
    }

    if ((sendCredentials === 'whatsapp' || sendCredentials === 'both') && phone) {
      const message = `Assalamu Alaikum ${name}!\n\nCongratulations! You have been appointed as Sadar of ${masjid.name}.\n\nTenure: ${tenureDuration.replace('_', ' ')}\nStart: ${startDate.toLocaleDateString()}\nEnd: ${endDate.toLocaleDateString()}\n\nYour login credentials:\nEmail: ${email || 'Not set'}\nPassword: ${tempPassword}\n\nPlease change your password after first login.\n\nDownload Masjid Khidmat app to get started!`;
      credentialsSent.whatsapp = true;
      credentialsSent.whatsappUrl = generateWhatsAppURL(message, phone);
    }
  }

  res.status(201).json({
    success: true,
    message: 'Sadar created successfully',
    data: {
      sadar: {
        _id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        tenureStart: startDate,
        tenureEnd: endDate,
        tenureDuration
      },
      isNewUser,
      tempPassword: isNewUser ? tempPassword : null,
      credentialsSent
    }
  });
});

// @desc    Get current Sadar details
// @route   GET /api/v1/masjids/:masjidId/sadar
// @access  Private
exports.getSadar = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  if (!masjid.currentSadar?.user) {
    return res.status(200).json({
      success: true,
      data: null,
      message: 'No Sadar assigned'
    });
  }

  const sadar = await User.findById(masjid.currentSadar.user)
    .select('name phone email avatar');

  if (!sadar) {
    return res.status(200).json({
      success: true,
      data: null,
      message: 'Sadar user not found'
    });
  }

  // Check if tenure has expired
  const now = new Date();
  const tenureExpired = masjid.currentSadar.tenureEnd && now > masjid.currentSadar.tenureEnd;

  res.status(200).json({
    success: true,
    data: {
      _id: sadar._id,
      name: sadar.name,
      phone: sadar.phone,
      email: sadar.email,
      avatar: sadar.avatar,
      tenureStart: masjid.currentSadar.tenureStart,
      tenureEnd: masjid.currentSadar.tenureEnd,
      tenureDuration: masjid.currentSadar.tenureDuration,
      tenureExpired,
      daysRemaining: tenureExpired ? 0 : Math.ceil((masjid.currentSadar.tenureEnd - now) / (1000 * 60 * 60 * 24))
    }
  });
});

// @desc    Get Sadar history
// @route   GET /api/v1/masjids/:masjidId/sadar/history
// @access  Private (Admin only)
exports.getSadarHistory = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  // Find all users who were ever sadar of this masjid (by looking at committee or checking membership history)
  // For now, we return users with sadar in their membership regardless of current role
  const users = await User.find({
    'memberships.masjid': masjidId
  }).select('name phone email memberships');

  // Get sadar history from committee records
  const masjid = await Masjid.findById(masjidId).select('committee currentSadar');

  const history = [];

  // Add committee members with sadar position
  if (masjid?.committee) {
    masjid.committee
      .filter(c => c.position === 'sadar')
      .forEach(c => {
        history.push({
          _id: c._id,
          userId: c.user,
          name: c.name,
          phone: c.phone,
          startDate: c.startDate,
          endDate: c.endDate,
          isCurrent: masjid.currentSadar?.user?.toString() === c.user?.toString()
        });
      });
  }

  // Add current sadar if not in committee
  if (masjid?.currentSadar?.user) {
    const exists = history.find(h => h.userId?.toString() === masjid.currentSadar.user.toString());
    if (!exists) {
      history.unshift({
        userId: masjid.currentSadar.user,
        name: masjid.currentSadar.name,
        phone: masjid.currentSadar.phone,
        startDate: masjid.currentSadar.tenureStart,
        endDate: masjid.currentSadar.tenureEnd,
        tenureDuration: masjid.currentSadar.tenureDuration,
        isCurrent: true
      });
    }
  }

  res.status(200).json({
    success: true,
    data: history
  });
});

// @desc    Remove/End Sadar tenure
// @route   DELETE /api/v1/masjids/:masjidId/sadar
// @access  Private (Admin only)
exports.removeSadar = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { demoteToMember = true } = req.body;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  if (!masjid.currentSadar?.user) {
    return next(new AppError('No Sadar to remove', 400));
  }

  // Demote current sadar to member
  if (demoteToMember) {
    const sadar = await User.findById(masjid.currentSadar.user);
    if (sadar) {
      const membership = sadar.memberships.find(
        m => m.masjid.toString() === masjidId && m.role === 'sadar'
      );
      if (membership) {
        membership.role = 'member';
        membership.tenureStart = null;
        membership.tenureEnd = null;
        membership.tenureDuration = null;
        await sadar.save();
      }
    }
  }

  // Add to committee history before clearing
  if (!masjid.committee) masjid.committee = [];
  masjid.committee.push({
    position: 'sadar',
    user: masjid.currentSadar.user,
    name: masjid.currentSadar.name,
    phone: masjid.currentSadar.phone,
    startDate: masjid.currentSadar.tenureStart,
    endDate: new Date()
  });

  // Clear current sadar
  masjid.currentSadar = null;
  await masjid.save();

  res.status(200).json({
    success: true,
    message: 'Sadar removed successfully'
  });
});

// =============================================
// IMAM SALARY MANAGEMENT
// =============================================

// @desc    Create/Add Imam with salary
// @route   POST /api/v1/masjids/:masjidId/imam
// @access  Private (Admin/Sadar only)
exports.createImam = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const {
    name,
    phone,
    email,
    salary,
    salaryPaymentDay = 1,
    bankDetails,
    sendCredentials = 'none'
  } = req.body;

  // Get masjid
  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  // Find or create user
  let user = await User.findOne({
    $or: [
      { phone },
      { email: email?.toLowerCase() }
    ].filter(Boolean)
  });

  let tempPassword = null;
  let isNewUser = false;

  if (user) {
    // Check if this user is already a member
    const existingMembership = user.memberships.find(
      m => m.masjid.toString() === masjidId
    );

    if (existingMembership) {
      // Update their role to imam with salary
      existingMembership.role = 'imam';
      existingMembership.salary = salary;
      existingMembership.salaryPaymentDay = salaryPaymentDay;
      existingMembership.bankDetails = bankDetails;
      existingMembership.status = 'verified';
    } else {
      // Add new membership as imam
      user.memberships.push({
        masjid: masjidId,
        role: 'imam',
        status: 'verified',
        isVoter: true,
        joinedAt: new Date(),
        salary,
        salaryPaymentDay,
        bankDetails
      });
    }
  } else {
    // Create new user
    isNewUser = true;
    tempPassword = User.generateTempPassword();

    user = new User({
      name,
      phone,
      email: email?.toLowerCase(),
      password: tempPassword,
      authMethod: 'email',
      accountType: 'staff',
      createdBy: req.user._id,
      memberships: [{
        masjid: masjidId,
        role: 'imam',
        status: 'verified',
        isVoter: true,
        joinedAt: new Date(),
        salary,
        salaryPaymentDay,
        bankDetails
      }]
    });
  }

  await user.save();

  // Send credentials if requested
  let credentialsSent = { email: false, whatsapp: false };

  if (isNewUser && tempPassword) {
    if ((sendCredentials === 'email' || sendCredentials === 'both') && email) {
      try {
        await emailService.sendCredentialsEmail(
          email,
          name,
          email,
          tempPassword,
          masjid.name,
          'imam'
        );
        credentialsSent.email = true;
      } catch (err) {
        logger.error('Failed to send credentials email:', err.message);
      }
    }

    if ((sendCredentials === 'whatsapp' || sendCredentials === 'both') && phone) {
      const message = `Assalamu Alaikum ${name}!\n\nYou have been appointed as Imam at ${masjid.name}.\n\nMonthly Salary: ₹${salary}\nPayment Day: ${salaryPaymentDay}th of every month\n\nYour login credentials:\nEmail: ${email || 'Not set'}\nPassword: ${tempPassword}\n\nPlease change your password after first login.\n\nDownload Masjid Khidmat app to get started!`;
      credentialsSent.whatsapp = true;
      credentialsSent.whatsappUrl = generateWhatsAppURL(message, phone);
    }
  }

  res.status(201).json({
    success: true,
    message: 'Imam created successfully',
    data: {
      imam: {
        _id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        salary,
        salaryPaymentDay,
        bankDetails: bankDetails ? { ...bankDetails, accountNumber: '****' + bankDetails.accountNumber?.slice(-4) } : null
      },
      isNewUser,
      tempPassword: isNewUser ? tempPassword : null,
      credentialsSent
    }
  });
});

// @desc    Get all imams of a masjid
// @route   GET /api/v1/masjids/:masjidId/imams
// @access  Private (Admin/Sadar only)
exports.getImams = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  const users = await User.find({
    'memberships.masjid': masjidId,
    'memberships.role': 'imam',
    'memberships.status': 'verified'
  }).select('name phone email avatar memberships');

  const imams = users.map(user => {
    const membership = user.memberships.find(
      m => m.masjid.toString() === masjidId && m.role === 'imam'
    );
    return {
      _id: user._id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      avatar: user.avatar,
      salary: membership?.salary,
      salaryPaymentDay: membership?.salaryPaymentDay,
      bankDetails: membership?.bankDetails ? {
        bankName: membership.bankDetails.bankName,
        accountName: membership.bankDetails.accountName,
        accountNumber: '****' + membership.bankDetails.accountNumber?.slice(-4)
      } : null,
      joinedAt: membership?.joinedAt
    };
  });

  res.status(200).json({
    success: true,
    count: imams.length,
    data: imams
  });
});

// @desc    Update Imam salary details
// @route   PATCH /api/v1/masjids/:masjidId/imam/:imamId
// @access  Private (Admin/Sadar only)
exports.updateImam = catchAsync(async (req, res, next) => {
  const { masjidId, imamId } = req.params;
  const { salary, salaryPaymentDay, bankDetails } = req.body;

  const user = await User.findById(imamId);
  if (!user) {
    return next(new AppError('Imam not found', 404));
  }

  const membership = user.memberships.find(
    m => m.masjid.toString() === masjidId && m.role === 'imam'
  );

  if (!membership) {
    return next(new AppError('User is not an Imam of this masjid', 400));
  }

  if (salary !== undefined) membership.salary = salary;
  if (salaryPaymentDay !== undefined) membership.salaryPaymentDay = salaryPaymentDay;
  if (bankDetails !== undefined) membership.bankDetails = bankDetails;

  await user.save();

  res.status(200).json({
    success: true,
    message: 'Imam details updated successfully',
    data: {
      _id: user._id,
      name: user.name,
      salary: membership.salary,
      salaryPaymentDay: membership.salaryPaymentDay,
      bankDetails: membership.bankDetails ? {
        bankName: membership.bankDetails.bankName,
        accountName: membership.bankDetails.accountName,
        accountNumber: '****' + membership.bankDetails.accountNumber?.slice(-4)
      } : null
    }
  });
});

// @desc    Get pending salaries for current month
// @route   GET /api/v1/masjids/:masjidId/salaries/pending
// @access  Private (Admin/Sadar only)
exports.getPendingSalaries = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  const pendingSalaries = await SalaryPayment.getPendingSalaries(masjidId);

  res.status(200).json({
    success: true,
    count: pendingSalaries.length,
    data: pendingSalaries
  });
});

// @desc    Pay salary to Imam
// @route   POST /api/v1/masjids/:masjidId/salaries/pay
// @access  Private (Admin/Sadar only)
exports.paySalary = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const {
    imamId,
    month,
    year,
    amount,
    bonus = 0,
    deductions = 0,
    paymentMethod = 'cash',
    transactionReference,
    notes
  } = req.body;

  // Get imam to verify and get base salary
  const imam = await User.findById(imamId);
  if (!imam) {
    return next(new AppError('Imam not found', 404));
  }

  const membership = imam.memberships.find(
    m => m.masjid.toString() === masjidId && m.role === 'imam'
  );

  if (!membership) {
    return next(new AppError('User is not an Imam of this masjid', 400));
  }

  const baseSalary = membership.salary || 0;
  const totalAmount = amount || (baseSalary + bonus - deductions);

  // Create salary payment record
  const payment = await SalaryPayment.create({
    masjid: masjidId,
    imam: imamId,
    month: month || new Date().getMonth() + 1,
    year: year || new Date().getFullYear(),
    amount: totalAmount,
    baseSalary,
    bonus,
    deductions,
    paymentMethod,
    transactionReference,
    status: 'paid',
    paidBy: req.user._id,
    paymentDate: new Date(),
    notes
  });

  res.status(201).json({
    success: true,
    message: 'Salary paid successfully',
    data: {
      payment: {
        _id: payment._id,
        imam: {
          _id: imam._id,
          name: imam.name
        },
        month: payment.month,
        year: payment.year,
        amount: payment.amount,
        baseSalary: payment.baseSalary,
        bonus: payment.bonus,
        deductions: payment.deductions,
        paymentMethod: payment.paymentMethod,
        paymentDate: payment.paymentDate,
        status: payment.status
      }
    }
  });
});

// @desc    Get salary history for an Imam
// @route   GET /api/v1/masjids/:masjidId/imam/:imamId/salary-history
// @access  Private (Admin/Sadar/Secretary)
exports.getImamSalaryHistory = catchAsync(async (req, res, next) => {
  const { masjidId, imamId } = req.params;
  const { year } = req.query;

  // Verify imam belongs to this masjid
  const imam = await User.findById(imamId);
  if (!imam) {
    return next(new AppError('Imam not found', 404));
  }

  const membership = imam.memberships.find(
    m => m.masjid.toString() === masjidId && m.role === 'imam'
  );

  if (!membership) {
    return next(new AppError('User is not an Imam of this masjid', 400));
  }

  const payments = await SalaryPayment.find({
    masjid: masjidId,
    imam: imamId,
    year: year ? parseInt(year) : new Date().getFullYear()
  })
    .sort({ month: -1 })
    .populate('paidBy', 'name');

  const totalPaid = payments.reduce((sum, p) => sum + (p.status === 'paid' ? p.amount : 0), 0);

  res.status(200).json({
    success: true,
    data: {
      imam: {
        _id: imam._id,
        name: imam.name,
        monthlySalary: membership.salary
      },
      year: year || new Date().getFullYear(),
      totalPaid,
      payments: payments.map(p => ({
        _id: p._id,
        month: p.month,
        year: p.year,
        amount: p.amount,
        baseSalary: p.baseSalary,
        bonus: p.bonus,
        deductions: p.deductions,
        paymentMethod: p.paymentMethod,
        paymentDate: p.paymentDate,
        status: p.status,
        paidBy: p.paidBy?.name,
        notes: p.notes
      }))
    }
  });
});

// @desc    Get all salary payments for a masjid
// @route   GET /api/v1/masjids/:masjidId/salaries
// @access  Private (Admin/Sadar/Secretary)
exports.getMasjidSalaries = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { month, year, status, page = 1, limit = 20 } = req.query;

  const query = { masjid: masjidId };
  if (month) query.month = parseInt(month);
  if (year) query.year = parseInt(year);
  if (status) query.status = status;

  const total = await SalaryPayment.countDocuments(query);
  const payments = await SalaryPayment.find(query)
    .sort({ year: -1, month: -1, paymentDate: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit))
    .populate('imam', 'name phone')
    .populate('paidBy', 'name');

  const totalAmount = await SalaryPayment.aggregate([
    { $match: { ...query, status: 'paid' } },
    { $group: { _id: null, total: { $sum: '$amount' } } }
  ]);

  res.status(200).json({
    success: true,
    count: payments.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / limit),
    totalAmount: totalAmount[0]?.total || 0,
    data: payments
  });
});
