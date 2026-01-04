const { Inventory, Rental, Transaction } = require('../models');
const { notifyMasjidAdmins, createNotification } = require('../services/notificationService');
const { generateRentalMessage, generateWhatsAppURL } = require('../services/whatsappService');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getPagination, calculateRent, formatCurrency } = require('../utils/helpers');

// @desc    Add inventory item
// @route   POST /api/v1/inventory/:masjidId
// @access  Private (Admin only)
exports.addItem = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const {
    name,
    nameHindi,
    nameUrdu,
    description,
    category,
    totalQuantity,
    rentPerDay,
    isFreeService,
    deposit
  } = req.body;

  const item = await Inventory.create({
    masjid: masjidId,
    name,
    nameHindi,
    nameUrdu,
    description,
    category,
    totalQuantity,
    availableQuantity: totalQuantity,
    rentPerDay: isFreeService ? 0 : rentPerDay,
    isFreeService,
    deposit
  });

  res.status(201).json({
    success: true,
    message: 'Item added successfully',
    data: item
  });
});

// @desc    Get all inventory items
// @route   GET /api/v1/inventory/:masjidId
// @access  Public
exports.getItems = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { category, available, page, limit } = req.query;
  const { skip, limit: pageLimit, page: pageNum } = getPagination(page, limit);

  const query = { masjid: masjidId, isActive: true };

  if (category) query.category = category;
  if (available === 'true') query.availableQuantity = { $gt: 0 };

  const [items, total] = await Promise.all([
    Inventory.find(query)
      .skip(skip)
      .limit(pageLimit)
      .sort({ category: 1, name: 1 }),
    Inventory.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: items,
    pagination: {
      page: pageNum,
      limit: pageLimit,
      total,
      pages: Math.ceil(total / pageLimit)
    }
  });
});

// @desc    Get single item
// @route   GET /api/v1/inventory/:masjidId/:itemId
// @access  Public
exports.getItem = catchAsync(async (req, res, next) => {
  const item = await Inventory.findOne({
    _id: req.params.itemId,
    masjid: req.params.masjidId
  });

  if (!item) {
    return next(new AppError('Item not found', 404));
  }

  res.status(200).json({
    success: true,
    data: item
  });
});

// @desc    Update inventory item
// @route   PATCH /api/v1/inventory/:masjidId/:itemId
// @access  Private (Admin only)
exports.updateItem = catchAsync(async (req, res, next) => {
  const allowedFields = [
    'name', 'nameHindi', 'nameUrdu', 'description', 'category',
    'totalQuantity', 'rentPerDay', 'isFreeService', 'deposit', 'condition', 'isActive'
  ];

  const updates = {};
  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  });

  // Recalculate available quantity if total changed
  if (updates.totalQuantity !== undefined) {
    const currentItem = await Inventory.findById(req.params.itemId);
    const rentedCount = currentItem.totalQuantity - currentItem.availableQuantity;
    updates.availableQuantity = updates.totalQuantity - rentedCount;
  }

  const item = await Inventory.findOneAndUpdate(
    { _id: req.params.itemId, masjid: req.params.masjidId },
    updates,
    { new: true, runValidators: true }
  );

  if (!item) {
    return next(new AppError('Item not found', 404));
  }

  res.status(200).json({
    success: true,
    data: item
  });
});

// @desc    Delete inventory item
// @route   DELETE /api/v1/inventory/:masjidId/:itemId
// @access  Private (Admin only)
exports.deleteItem = catchAsync(async (req, res, next) => {
  const item = await Inventory.findOneAndUpdate(
    { _id: req.params.itemId, masjid: req.params.masjidId },
    { isActive: false },
    { new: true }
  );

  if (!item) {
    return next(new AppError('Item not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Item deleted successfully'
  });
});

// @desc    Request rental booking
// @route   POST /api/v1/inventory/:masjidId/:itemId/rent
// @access  Private
exports.requestRental = catchAsync(async (req, res, next) => {
  const { masjidId, itemId } = req.params;
  const { borrowerName, borrowerPhone, borrowerAddress, quantity = 1, purpose, startDate, expectedReturnDate } = req.body;

  const item = await Inventory.findById(itemId);
  if (!item) {
    return next(new AppError('Item not found', 404));
  }

  if (item.availableQuantity < quantity) {
    return next(new AppError(`Only ${item.availableQuantity} items available`, 400));
  }

  const rental = await Rental.create({
    masjid: masjidId,
    item: itemId,
    user: req.user._id,
    borrowerName,
    borrowerPhone,
    borrowerAddress,
    quantity,
    purpose,
    startDate,
    expectedReturnDate,
    rentPerDay: item.rentPerDay,
    depositPaid: item.deposit * quantity
  });

  // Notify admins
  await notifyMasjidAdmins(
    masjidId,
    'rental_request',
    'New Rental Request',
    `${borrowerName} requested ${item.name} for ${quantity} quantity`,
    { rentalId: rental._id, itemId }
  );

  res.status(201).json({
    success: true,
    message: 'Rental request submitted successfully',
    data: rental
  });
});

// @desc    Get rentals
// @route   GET /api/v1/inventory/:masjidId/rentals
// @access  Private (Admin)
exports.getRentals = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { status, page, limit } = req.query;
  const { skip, limit: pageLimit, page: pageNum } = getPagination(page, limit);

  const query = { masjid: masjidId };
  if (status) query.status = status;

  const [rentals, total] = await Promise.all([
    Rental.find(query)
      .populate('item', 'name nameHindi rentPerDay')
      .populate('user', 'name phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(pageLimit),
    Rental.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: rentals,
    pagination: {
      page: pageNum,
      limit: pageLimit,
      total,
      pages: Math.ceil(total / pageLimit)
    }
  });
});

// @desc    Approve/Reject rental
// @route   PATCH /api/v1/inventory/:masjidId/rentals/:rentalId
// @access  Private (Admin)
exports.handleRentalRequest = catchAsync(async (req, res, next) => {
  const { rentalId, masjidId } = req.params;
  const { action, notes } = req.body;

  const rental = await Rental.findById(rentalId).populate('item');
  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  if (!['approve', 'reject'].includes(action)) {
    return next(new AppError('Invalid action', 400));
  }

  if (action === 'approve') {
    // Check availability again
    if (rental.item.availableQuantity < rental.quantity) {
      return next(new AppError('Item no longer available', 400));
    }

    rental.status = 'active';
    rental.approvedBy = req.user._id;
    rental.condition.atPickup = rental.item.condition;

    // Update inventory
    await Inventory.findByIdAndUpdate(rental.item._id, {
      $inc: { availableQuantity: -rental.quantity }
    });

    // Notify user
    await createNotification({
      userId: rental.user,
      masjidId,
      type: 'rental_approved',
      title: 'Rental Approved',
      body: `Your request for ${rental.item.name} has been approved`
    });
  } else {
    rental.status = 'cancelled';

    await createNotification({
      userId: rental.user,
      masjidId,
      type: 'rental_rejected',
      title: 'Rental Rejected',
      body: `Your request for ${rental.item.name} has been rejected`
    });
  }

  rental.notes = notes;
  await rental.save();

  res.status(200).json({
    success: true,
    message: `Rental ${action}d successfully`,
    data: rental
  });
});

// @desc    Process return
// @route   POST /api/v1/inventory/:masjidId/rentals/:rentalId/return
// @access  Private (Admin)
exports.processReturn = catchAsync(async (req, res, next) => {
  const { rentalId, masjidId } = req.params;
  const { conditionAtReturn, notes } = req.body;

  const rental = await Rental.findById(rentalId).populate('item');
  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  if (rental.status !== 'active') {
    return next(new AppError('This rental is not active', 400));
  }

  // Process return and calculate rent
  const actualRent = rental.processReturn(new Date(), conditionAtReturn);
  rental.returnedTo = req.user._id;
  rental.notes = notes;

  // Create transaction for rent income
  if (actualRent > 0) {
    const transaction = await Transaction.create({
      masjid: masjidId,
      type: 'credit',
      category: 'rent_income',
      amount: actualRent,
      donor: { name: rental.borrowerName, phone: rental.borrowerPhone },
      description: `Rent for ${rental.item.name}`,
      paymentMode: 'cash',
      collectedBy: req.user._id,
      status: 'approved'
    });

    rental.transaction = transaction._id;
  }

  // Update inventory
  await Inventory.findByIdAndUpdate(rental.item._id, {
    $inc: { availableQuantity: rental.quantity },
    condition: conditionAtReturn
  });

  await rental.save();

  // Generate WhatsApp message
  const language = req.user.languagePreference || 'hi';
  const message = generateRentalMessage(language, 'return', {
    itemName: rental.item.name,
    userName: rental.borrowerName,
    amount: formatCurrency(actualRent)
  });

  res.status(200).json({
    success: true,
    message: 'Return processed successfully',
    data: {
      rental,
      whatsappUrl: generateWhatsAppURL(message, rental.borrowerPhone)
    }
  });
});

// @desc    Get user's rentals
// @route   GET /api/v1/inventory/my-rentals
// @access  Private
exports.getMyRentals = catchAsync(async (req, res, next) => {
  const { status } = req.query;

  const query = { user: req.user._id };

  if (status === 'active') {
    query.status = { $in: ['pending', 'approved', 'active'] };
  } else if (status === 'completed') {
    query.status = { $in: ['completed', 'cancelled'] };
  }

  const rentals = await Rental.find(query)
    .populate('item', 'name nameHindi rentPerDay isFreeService')
    .populate('masjid', 'name')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: rentals
  });
});

// @desc    Request return by user
// @route   POST /api/v1/inventory/rentals/:rentalId/request-return
// @access  Private
exports.requestReturn = catchAsync(async (req, res, next) => {
  const { rentalId } = req.params;

  const rental = await Rental.findOne({
    _id: rentalId,
    user: req.user._id
  }).populate('item masjid');

  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  if (!['approved', 'active'].includes(rental.status)) {
    return next(new AppError('This rental cannot be returned', 400));
  }

  // Mark as return requested (or you can directly mark as completed for simpler flow)
  rental.status = 'returned';
  rental.actualReturnDate = new Date();
  await rental.save();

  // Notify masjid admins
  await notifyMasjidAdmins(
    rental.masjid._id,
    'rental_return',
    'Item Return Request',
    `${rental.borrowerName} has requested to return ${rental.item.name}`,
    { rentalId: rental._id }
  );

  res.status(200).json({
    success: true,
    message: 'Return request submitted successfully'
  });
});
