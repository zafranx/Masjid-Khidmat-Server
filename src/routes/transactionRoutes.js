const express = require('express');
const router = express.Router();
const transactionController = require('../controllers/transactionController');
const { protect, isMasjidAdmin, canCollect } = require('../middleware/auth');
const { validate, validateQuery } = require('../middleware/validate');
const { donationLimiter } = require('../middleware/rateLimiter');
const {
  createDonationSchema,
  createExpenseSchema,
  getTransactionsSchema
} = require('../validators/transactionValidator');

// All routes are protected
router.use(protect);

// Donation routes (Admin/Collector)
router.post(
  '/donation',
  donationLimiter,
  validate(createDonationSchema),
  canCollect,
  transactionController.addDonation
);

// Expense routes (Admin only)
router.post(
  '/expense',
  validate(createExpenseSchema),
  transactionController.addExpense
);

// Get transactions
router.get('/', validateQuery(getTransactionsSchema), transactionController.getTransactions);
router.get('/:id', transactionController.getTransaction);

// Dashboard stats
router.get('/stats/:masjidId', transactionController.getDashboardStats);
router.get('/report/:masjidId', isMasjidAdmin, transactionController.getMonthlyReport);

// Export transactions (CSV/JSON)
router.get('/export/:masjidId', transactionController.exportTransactions);

// Update WhatsApp status
router.patch('/:id/whatsapp', transactionController.updateWhatsAppStatus);

module.exports = router;
