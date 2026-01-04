const { Masjid, User } = require('../models');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getPagination } = require('../utils/helpers');
const { generateMasjidQRCode } = require('../services/qrService');

// @desc    Register new masjid
// @route   POST /api/v1/masjids
// @access  Private
exports.createMasjid = catchAsync(async (req, res, next) => {
  const { name, address, location, whatsappGroupLink, description } = req.body;

  // Create masjid
  const masjid = await Masjid.create({
    name,
    address,
    location: location ? {
      type: 'Point',
      coordinates: [location.longitude, location.latitude]
    } : undefined,
    whatsappGroupLink,
    description,
    admin: req.user._id
  });

  // Add user as admin of this masjid
  await User.findByIdAndUpdate(req.user._id, {
    $push: {
      memberships: {
        masjid: masjid._id,
        role: 'admin',
        status: 'verified',
        isVoter: true
      }
    }
  });

  res.status(201).json({
    success: true,
    message: 'Masjid registered successfully',
    data: masjid
  });
});

// @desc    Get all masjids (with optional filters)
// @route   GET /api/v1/masjids
// @access  Public
exports.getMasjids = catchAsync(async (req, res, next) => {
  const { city, search, page, limit, sort = '-createdAt', showAll } = req.query;
  const { skip, limit: pageLimit, page: pageNum } = getPagination(page, limit);

  // By default only show active masjids, but allow showAll for admin views
  const query = showAll === 'true' ? {} : { isActive: true };

  if (city) {
    query['address.city'] = new RegExp(city, 'i');
  }

  if (search) {
    query.name = new RegExp(search, 'i');
  }

  const [masjids, total] = await Promise.all([
    Masjid.find(query)
      .select('name code address.city address.state prayerTimes stats.totalMembers location isActive createdAt')
      .skip(skip)
      .limit(pageLimit)
      .sort(sort),
    Masjid.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: masjids,
    pagination: {
      page: pageNum,
      limit: pageLimit,
      total,
      pages: Math.ceil(total / pageLimit)
    }
  });
});

// @desc    Get nearby masjids
// @route   GET /api/v1/masjids/nearby
// @access  Public
exports.getNearbyMasjids = catchAsync(async (req, res, next) => {
  const { latitude, longitude, radius, maxDistance } = req.query;
  const distanceKm = parseInt(maxDistance || radius || 50);

  if (!latitude || !longitude) {
    return next(new AppError('Latitude and longitude are required', 400));
  }

  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);

  // Helper function to calculate distance between two coordinates (Haversine formula)
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // Distance in km
  };

  // Try to use geospatial query if 2dsphere index exists
  let masjids;
  try {
    masjids = await Masjid.find({
      isActive: true,
      location: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [lng, lat]
          },
          $maxDistance: distanceKm * 1000 // Convert km to meters
        }
      }
    }).select('name code address prayerTimes location stats');

    // Add distance to each masjid
    masjids = masjids.map(masjid => {
      const obj = masjid.toObject();
      if (masjid.location?.coordinates) {
        const [mLng, mLat] = masjid.location.coordinates;
        obj.distance = calculateDistance(lat, lng, mLat, mLng);
      }
      return obj;
    });
  } catch (error) {
    // If geospatial query fails (no index), fallback to fetching all and filtering
    console.log('Geospatial query failed, using fallback:', error.message);
    const allMasjids = await Masjid.find({ isActive: true })
      .select('name code address prayerTimes location stats');

    masjids = allMasjids
      .map(masjid => {
        const obj = masjid.toObject();
        if (masjid.location?.coordinates) {
          const [mLng, mLat] = masjid.location.coordinates;
          obj.distance = calculateDistance(lat, lng, mLat, mLng);
        } else {
          obj.distance = Infinity;
        }
        return obj;
      })
      .filter(m => m.distance <= distanceKm)
      .sort((a, b) => a.distance - b.distance);
  }

  res.status(200).json({
    success: true,
    data: masjids,
    count: masjids.length
  });
});

// @desc    Get single masjid details
// @route   GET /api/v1/masjids/:id
// @access  Public
exports.getMasjid = catchAsync(async (req, res, next) => {
  const masjid = await Masjid.findById(req.params.id)
    .populate('admin', 'name phone')
    .populate('committee.user', 'name phone');

  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  res.status(200).json({
    success: true,
    data: masjid
  });
});

// @desc    Update masjid
// @route   PATCH /api/v1/masjids/:masjidId
// @access  Private (Admin only)
exports.updateMasjid = catchAsync(async (req, res, next) => {
  const allowedFields = ['name', 'address', 'location', 'whatsappGroupLink', 'description', 'settings'];
  const updates = {};

  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      if (field === 'location' && req.body[field]) {
        updates.location = {
          type: 'Point',
          coordinates: [req.body[field].longitude, req.body[field].latitude]
        };
      } else {
        updates[field] = req.body[field];
      }
    }
  });

  const masjid = await Masjid.findByIdAndUpdate(
    req.params.masjidId,
    updates,
    { new: true, runValidators: true }
  );

  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  res.status(200).json({
    success: true,
    data: masjid
  });
});

// @desc    Update prayer times
// @route   PATCH /api/v1/masjids/:masjidId/prayer-times
// @access  Private (Admin only)
exports.updatePrayerTimes = catchAsync(async (req, res, next) => {
  const masjid = await Masjid.findByIdAndUpdate(
    req.params.masjidId,
    { prayerTimes: req.body },
    { new: true }
  );

  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Prayer times updated successfully',
    data: masjid.prayerTimes
  });
});

// @desc    Update committee
// @route   PATCH /api/v1/masjids/:masjidId/committee
// @access  Private (Admin only)
exports.updateCommittee = catchAsync(async (req, res, next) => {
  const { action, member } = req.body;

  const masjid = await Masjid.findById(req.params.masjidId);

  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  if (action === 'add') {
    masjid.committee.push(member);
  } else if (action === 'remove') {
    masjid.committee = masjid.committee.filter(
      m => m._id.toString() !== member.id
    );
  } else if (action === 'update') {
    const index = masjid.committee.findIndex(
      m => m._id.toString() === member.id
    );
    if (index !== -1) {
      masjid.committee[index] = { ...masjid.committee[index].toObject(), ...member };
    }
  }

  await masjid.save();

  res.status(200).json({
    success: true,
    message: 'Committee updated successfully',
    data: masjid.committee
  });
});

// @desc    Request to join masjid
// @route   POST /api/v1/masjids/:masjidId/join
// @access  Private
exports.requestToJoin = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  // Check if already a member
  const existingMembership = req.user.memberships.find(
    m => m.masjid.toString() === masjidId
  );

  if (existingMembership) {
    return next(new AppError('You already have a membership request for this masjid', 400));
  }

  await User.findByIdAndUpdate(req.user._id, {
    $push: {
      memberships: {
        masjid: masjidId,
        role: 'member',
        status: 'pending',
        isVoter: false
      }
    }
  });

  res.status(200).json({
    success: true,
    message: 'Membership request sent successfully'
  });
});

// @desc    Get membership requests
// @route   GET /api/v1/masjids/:masjidId/members/requests
// @access  Private (Admin only)
exports.getMembershipRequests = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  const users = await User.find({
    'memberships.masjid': masjidId,
    'memberships.status': 'pending'
  }).select('name phone memberships');

  const requests = users.map(user => ({
    userId: user._id,
    name: user.name,
    phone: user.phone,
    requestedAt: user.memberships.find(m => m.masjid.toString() === masjidId)?.joinedAt
  }));

  res.status(200).json({
    success: true,
    data: requests
  });
});

// @desc    Approve/Reject membership request
// @route   PATCH /api/v1/masjids/:masjidId/members/:userId
// @access  Private (Admin only)
exports.handleMembershipRequest = catchAsync(async (req, res, next) => {
  const { masjidId, userId } = req.params;
  const { action, role, isVoter } = req.body;

  if (!['approve', 'reject'].includes(action)) {
    return next(new AppError('Invalid action. Use "approve" or "reject"', 400));
  }

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const membershipIndex = user.memberships.findIndex(
    m => m.masjid.toString() === masjidId
  );

  if (membershipIndex === -1) {
    return next(new AppError('Membership request not found', 404));
  }

  if (action === 'approve') {
    user.memberships[membershipIndex].status = 'verified';
    user.memberships[membershipIndex].role = role || 'member';
    user.memberships[membershipIndex].isVoter = isVoter || false;

    // Update masjid member count
    await Masjid.findByIdAndUpdate(masjidId, {
      $inc: { 'stats.totalMembers': 1 }
    });
  } else {
    user.memberships[membershipIndex].status = 'rejected';
  }

  await user.save();

  res.status(200).json({
    success: true,
    message: `Membership ${action}d successfully`
  });
});

// @desc    Get masjid members
// @route   GET /api/v1/masjids/:masjidId/members
// @access  Private (Admin only)
exports.getMembers = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { status, role, page, limit } = req.query;
  const { skip, limit: pageLimit, page: pageNum } = getPagination(page, limit);

  // Default to verified members
  const memberQuery = { 'memberships.masjid': masjidId };
  if (!status) {
    memberQuery['memberships.status'] = 'verified';
  } else {
    memberQuery['memberships.status'] = status;
  }
  if (role) {
    memberQuery['memberships.role'] = role;
  }

  const [users, total] = await Promise.all([
    User.find(memberQuery)
      .select('name phone memberships')
      .skip(skip)
      .limit(pageLimit),
    User.countDocuments(memberQuery)
  ]);

  const members = users.map(user => {
    const membership = user.memberships.find(m => m.masjid.toString() === masjidId);
    return {
      _id: user._id,
      userId: user._id,
      name: user.name,
      phone: user.phone,
      role: membership?.role,
      status: membership?.status,
      isVoter: membership?.isVoter,
      joinedAt: membership?.joinedAt
    };
  });

  res.status(200).json({
    success: true,
    data: members,
    pagination: {
      page: pageNum,
      limit: pageLimit,
      total,
      pages: Math.ceil(total / pageLimit)
    }
  });
});

// @desc    Approve membership request
// @route   POST /api/v1/masjids/:masjidId/approve
// @access  Private (Admin only)
exports.approveMembership = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { userId, role = 'member' } = req.body;

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const membershipIndex = user.memberships.findIndex(
    m => m.masjid.toString() === masjidId
  );

  if (membershipIndex === -1) {
    return next(new AppError('Membership request not found', 404));
  }

  user.memberships[membershipIndex].status = 'verified';
  user.memberships[membershipIndex].role = role;
  user.memberships[membershipIndex].isVoter = true;

  await user.save();

  // Update masjid member count
  await Masjid.findByIdAndUpdate(masjidId, {
    $inc: { 'stats.totalMembers': 1 }
  });

  res.status(200).json({
    success: true,
    message: 'Membership approved successfully'
  });
});

// @desc    Reject membership request
// @route   POST /api/v1/masjids/:masjidId/reject
// @access  Private (Admin only)
exports.rejectMembership = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { userId } = req.body;

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  // Remove the membership entry
  user.memberships = user.memberships.filter(
    m => m.masjid.toString() !== masjidId
  );

  await user.save();

  res.status(200).json({
    success: true,
    message: 'Membership request rejected'
  });
});

// @desc    Update member role
// @route   PATCH /api/v1/masjids/:masjidId/members/:userId/role
// @access  Private (Admin only)
exports.updateMemberRole = catchAsync(async (req, res, next) => {
  const { masjidId, userId } = req.params;
  const { role } = req.body;

  if (!['admin', 'collector', 'member'].includes(role)) {
    return next(new AppError('Invalid role', 400));
  }

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const membershipIndex = user.memberships.findIndex(
    m => m.masjid.toString() === masjidId && m.status === 'verified'
  );

  if (membershipIndex === -1) {
    return next(new AppError('Member not found', 404));
  }

  user.memberships[membershipIndex].role = role;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Member role updated successfully'
  });
});

// @desc    Remove member from masjid
// @route   DELETE /api/v1/masjids/:masjidId/members/:userId
// @access  Private (Admin only)
exports.removeMember = catchAsync(async (req, res, next) => {
  const { masjidId, userId } = req.params;

  // Cannot remove yourself
  if (userId === req.user._id.toString()) {
    return next(new AppError('You cannot remove yourself', 400));
  }

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const membership = user.memberships.find(
    m => m.masjid.toString() === masjidId
  );

  if (!membership) {
    return next(new AppError('Member not found', 404));
  }

  // Cannot remove admin
  if (membership.role === 'admin') {
    return next(new AppError('Cannot remove admin member', 400));
  }

  // Remove membership
  user.memberships = user.memberships.filter(
    m => m.masjid.toString() !== masjidId
  );

  await user.save();

  // Update masjid member count
  if (membership.status === 'verified') {
    await Masjid.findByIdAndUpdate(masjidId, {
      $inc: { 'stats.totalMembers': -1 }
    });
  }

  res.status(200).json({
    success: true,
    message: 'Member removed successfully'
  });
});

// @desc    Delete masjid
// @route   DELETE /api/v1/masjids/:masjidId
// @access  Private (Super Admin only)
exports.deleteMasjid = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  // Remove all memberships related to this masjid from users
  await User.updateMany(
    { 'memberships.masjid': masjidId },
    { $pull: { memberships: { masjid: masjidId } } }
  );

  await Masjid.findByIdAndDelete(masjidId);

  res.status(200).json({
    success: true,
    message: 'Masjid deleted successfully'
  });
});

// @desc    Toggle masjid active status
// @route   PATCH /api/v1/masjids/:masjidId/toggle-active
// @access  Private (Super Admin only)
exports.toggleMasjidActive = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  masjid.isActive = !masjid.isActive;
  await masjid.save();

  res.status(200).json({
    success: true,
    message: `Masjid ${masjid.isActive ? 'activated' : 'deactivated'} successfully`,
    data: { isActive: masjid.isActive }
  });
});

// @desc    Get/Generate QR code for masjid
// @route   GET /api/v1/masjids/:masjidId/qr-code
// @access  Public
exports.getQRCode = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { regenerate } = req.query;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  // Return existing QR code if available and not forcing regeneration
  if (masjid.qrCode && regenerate !== 'true') {
    return res.status(200).json({
      success: true,
      data: {
        qrCode: masjid.qrCode,
        masjidName: masjid.name,
        code: masjid.code,
        sadarName: masjid.currentSadar?.name || null,
        sadarPhone: masjid.currentSadar?.phone || null,
        city: masjid.address?.city || null
      }
    });
  }

  // Generate new QR code
  const qrCodeData = await generateMasjidQRCode({
    code: masjid.code,
    name: masjid.name,
    sadarName: masjid.currentSadar?.name,
    sadarPhone: masjid.currentSadar?.phone,
    city: masjid.address?.city,
    address: masjid.address?.street
  });

  // Save QR code to masjid
  masjid.qrCode = qrCodeData;
  await masjid.save();

  res.status(200).json({
    success: true,
    data: {
      qrCode: qrCodeData,
      masjidName: masjid.name,
      code: masjid.code,
      sadarName: masjid.currentSadar?.name || null,
      sadarPhone: masjid.currentSadar?.phone || null,
      city: masjid.address?.city || null
    }
  });
});

// @desc    Regenerate QR code (when Sadar changes)
// @route   POST /api/v1/masjids/:masjidId/qr-code/regenerate
// @access  Private (Admin only)
exports.regenerateQRCode = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;

  const masjid = await Masjid.findById(masjidId);
  if (!masjid) {
    return next(new AppError('Masjid not found', 404));
  }

  // Generate new QR code
  const qrCodeData = await generateMasjidQRCode({
    code: masjid.code,
    name: masjid.name,
    sadarName: masjid.currentSadar?.name,
    sadarPhone: masjid.currentSadar?.phone,
    city: masjid.address?.city,
    address: masjid.address?.street
  });

  // Save QR code to masjid
  masjid.qrCode = qrCodeData;
  await masjid.save();

  res.status(200).json({
    success: true,
    message: 'QR code regenerated successfully',
    data: {
      qrCode: qrCodeData,
      masjidName: masjid.name,
      code: masjid.code,
      sadarName: masjid.currentSadar?.name || null,
      sadarPhone: masjid.currentSadar?.phone || null
    }
  });
});
