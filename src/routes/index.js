const express = require('express');
const router = express.Router();

const authRoutes = require('./authRoutes');
const masjidRoutes = require('./masjidRoutes');
const transactionRoutes = require('./transactionRoutes');
const inventoryRoutes = require('./inventoryRoutes');
const electionRoutes = require('./electionRoutes');
const notificationRoutes = require('./notificationRoutes');
const prayerTimesRoutes = require('./prayerTimesRoutes');
const userRoutes = require('./userRoutes');
const adminRoutes = require('./adminRoutes');

// Root API info
router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Masjid Khidmat API v1',
    version: '1.0.0',
    endpoints: {
      health: '/api/v1/health',
      auth: '/api/v1/auth',
      masjids: '/api/v1/masjids',
      transactions: '/api/v1/transactions',
      inventory: '/api/v1/inventory',
      elections: '/api/v1/elections',
      notifications: '/api/v1/notifications',
      prayerTimes: '/api/v1/prayer-times',
      users: '/api/v1/users',
      admin: '/api/v1/admin'
    }
  });
});

// Health check
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Masjid Khidmat API is running',
    timestamp: new Date().toISOString()
  });
});

// Mount routes
router.use('/auth', authRoutes);
router.use('/masjids', masjidRoutes);
router.use('/transactions', transactionRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/elections', electionRoutes);
router.use('/notifications', notificationRoutes);
router.use('/prayer-times', prayerTimesRoutes);
router.use('/users', userRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
