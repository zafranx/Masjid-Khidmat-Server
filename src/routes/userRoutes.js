const express = require('express');
const router = express.Router();

const {
  getUsers,
  getUser,
  updateUser,
  deleteUser,
  toggleUserActive
} = require('../controllers/userController');

const { protect, restrictTo } = require('../middleware/auth');

// All routes require authentication and super_admin role
router.use(protect);
router.use(restrictTo('super_admin'));

router.route('/')
  .get(getUsers);

router.route('/:id')
  .get(getUser)
  .patch(updateUser)
  .delete(deleteUser);

router.patch('/:id/toggle-active', toggleUserActive);

module.exports = router;
