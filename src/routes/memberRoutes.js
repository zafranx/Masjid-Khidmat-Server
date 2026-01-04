const express = require('express');
const router = express.Router({ mergeParams: true }); // To access masjidId from parent route
const memberController = require('../controllers/memberController');
const { protect, isMasjidAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createMemberSchema, updateMemberSchema } = require('../validators/memberValidator');

// All routes require authentication and masjid admin access
router.use(protect);
router.use(isMasjidAdmin);

// Member management routes
router.route('/')
  .get(memberController.getMembers)
  .post(validate(createMemberSchema), memberController.createMember);

router.route('/stats')
  .get(memberController.getMemberStats);

router.route('/:userId')
  .patch(validate(updateMemberSchema), memberController.updateMember)
  .delete(memberController.removeMember);

router.route('/:userId/resend-credentials')
  .post(memberController.resendCredentials);

module.exports = router;
