const express = require('express');
const router = express.Router();
const prayerTimesController = require('../controllers/prayerTimesController');

// Public routes - no authentication required
router.get('/', prayerTimesController.getPrayerTimes);
router.get('/monthly', prayerTimesController.getMonthlyPrayerTimes);

module.exports = router;
