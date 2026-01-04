const prayerTimesService = require('../services/prayerTimesService');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// @desc    Get prayer times for location
// @route   GET /api/v1/prayer-times
// @access  Public
exports.getPrayerTimes = catchAsync(async (req, res, next) => {
  const { latitude, longitude, method } = req.query;

  if (!latitude || !longitude) {
    return next(new AppError('Latitude and longitude are required', 400));
  }

  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);

  if (isNaN(lat) || isNaN(lng)) {
    return next(new AppError('Invalid latitude or longitude', 400));
  }

  if (lat < -90 || lat > 90) {
    return next(new AppError('Latitude must be between -90 and 90', 400));
  }

  if (lng < -180 || lng > 180) {
    return next(new AppError('Longitude must be between -180 and 180', 400));
  }

  const prayerTimes = await prayerTimesService.getPrayerTimes(
    lat,
    lng,
    new Date(),
    method ? parseInt(method) : 1
  );

  res.status(200).json({
    success: true,
    data: prayerTimes,
  });
});

// @desc    Get monthly prayer times calendar
// @route   GET /api/v1/prayer-times/monthly
// @access  Public
exports.getMonthlyPrayerTimes = catchAsync(async (req, res, next) => {
  const { latitude, longitude, month, year, method } = req.query;

  if (!latitude || !longitude) {
    return next(new AppError('Latitude and longitude are required', 400));
  }

  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);
  const m = month ? parseInt(month) : new Date().getMonth() + 1;
  const y = year ? parseInt(year) : new Date().getFullYear();

  if (isNaN(lat) || isNaN(lng)) {
    return next(new AppError('Invalid latitude or longitude', 400));
  }

  if (m < 1 || m > 12) {
    return next(new AppError('Month must be between 1 and 12', 400));
  }

  const monthlyTimes = await prayerTimesService.getMonthlyPrayerTimes(
    lat,
    lng,
    m,
    y,
    method ? parseInt(method) : 1
  );

  res.status(200).json({
    success: true,
    data: monthlyTimes,
  });
});
