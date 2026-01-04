const express = require('express');
const router = express.Router();

const {
  getStats,
  getRecentActivity,
  getAllMasjids
} = require('../controllers/adminController');

const { protect, restrictTo } = require('../middleware/auth');

// All routes require authentication and super_admin role
router.use(protect);
router.use(restrictTo('super_admin'));

router.get('/stats', getStats);
router.get('/activity', getRecentActivity);
router.get('/masjids', getAllMasjids);

module.exports = router;
