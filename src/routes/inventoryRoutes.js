const express = require('express');
const router = express.Router();
const inventoryController = require('../controllers/inventoryController');
const { protect, isMasjidAdmin, isMasjidMember, isMasjidCollector } = require('../middleware/auth');

// Protected routes must come first for specific paths
router.use(protect);

// User's rentals (must come before /:masjidId to avoid route conflict)
router.get('/my-rentals', inventoryController.getMyRentals);
router.post('/rentals/:rentalId/request-return', inventoryController.requestReturn);

// Public route for viewing inventory
router.get('/:masjidId', inventoryController.getItems);
router.get('/:masjidId/:itemId', inventoryController.getItem);

// Admin and Collector routes (collectors can also manage inventory)
router.post('/:masjidId', isMasjidCollector, inventoryController.addItem);
router.patch('/:masjidId/:itemId', isMasjidCollector, inventoryController.updateItem);
router.delete('/:masjidId/:itemId', isMasjidAdmin, inventoryController.deleteItem);

// Rental routes - any authenticated user can request rental
router.post('/:masjidId/:itemId/rent', inventoryController.requestRental);
router.get('/:masjidId/rentals', isMasjidAdmin, inventoryController.getRentals);
router.patch('/:masjidId/rentals/:rentalId', isMasjidAdmin, inventoryController.handleRentalRequest);
router.post('/:masjidId/rentals/:rentalId/return', isMasjidAdmin, inventoryController.processReturn);

module.exports = router;
