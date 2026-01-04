const express = require('express');
const router = express.Router();
const masjidController = require('../controllers/masjidController');
const memberController = require('../controllers/memberController');
const { protect, isMasjidAdmin, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createMasjidSchema,
  updateMasjidSchema,
  prayerTimesSchema
} = require('../validators/masjidValidator');
const { createMemberSchema, updateMemberSchema } = require('../validators/memberValidator');

// Public routes
router.get('/', masjidController.getMasjids);
router.get('/nearby', masjidController.getNearbyMasjids);
router.get('/:id', masjidController.getMasjid);
router.get('/:masjidId/qr-code', masjidController.getQRCode);

// Protected routes
router.use(protect);

router.post('/', validate(createMasjidSchema), masjidController.createMasjid);
router.post('/:masjidId/join', masjidController.requestToJoin);

// Admin only routes
router.patch('/:masjidId', isMasjidAdmin, validate(updateMasjidSchema), masjidController.updateMasjid);
router.patch('/:masjidId/prayer-times', isMasjidAdmin, validate(prayerTimesSchema), masjidController.updatePrayerTimes);
router.patch('/:masjidId/committee', isMasjidAdmin, masjidController.updateCommittee);
router.post('/:masjidId/qr-code/regenerate', isMasjidAdmin, masjidController.regenerateQRCode);

// Super admin only routes
router.delete('/:masjidId', restrictTo('super_admin'), masjidController.deleteMasjid);
router.patch('/:masjidId/toggle-active', restrictTo('super_admin'), masjidController.toggleMasjidActive);

// Member management (using memberController)
router.get('/:masjidId/members', isMasjidAdmin, memberController.getMembers);
router.get('/:masjidId/members/stats', isMasjidAdmin, memberController.getMemberStats);
router.post('/:masjidId/members', isMasjidAdmin, validate(createMemberSchema), memberController.createMember);
router.patch('/:masjidId/members/:userId', isMasjidAdmin, validate(updateMemberSchema), memberController.updateMember);
router.delete('/:masjidId/members/:userId', isMasjidAdmin, memberController.removeMember);
router.post('/:masjidId/members/:userId/resend-credentials', isMasjidAdmin, memberController.resendCredentials);

// Sadar management (using memberController)
router.get('/:masjidId/sadar', protect, memberController.getSadar);
router.post('/:masjidId/sadar', isMasjidAdmin, memberController.createSadar);
router.get('/:masjidId/sadar/history', isMasjidAdmin, memberController.getSadarHistory);
router.delete('/:masjidId/sadar', isMasjidAdmin, memberController.removeSadar);

// Imam management (using memberController)
router.get('/:masjidId/imams', isMasjidAdmin, memberController.getImams);
router.post('/:masjidId/imam', isMasjidAdmin, memberController.createImam);
router.patch('/:masjidId/imam/:imamId', isMasjidAdmin, memberController.updateImam);
router.get('/:masjidId/imam/:imamId/salary-history', isMasjidAdmin, memberController.getImamSalaryHistory);

// Salary management (using memberController)
router.get('/:masjidId/salaries', isMasjidAdmin, memberController.getMasjidSalaries);
router.get('/:masjidId/salaries/pending', isMasjidAdmin, memberController.getPendingSalaries);
router.post('/:masjidId/salaries/pay', isMasjidAdmin, memberController.paySalary);

// Membership requests (using masjidController)
router.get('/:masjidId/pending-requests', isMasjidAdmin, masjidController.getMembershipRequests);
router.get('/:masjidId/members/requests', isMasjidAdmin, masjidController.getMembershipRequests);
router.patch('/:masjidId/members/:userId/request', isMasjidAdmin, masjidController.handleMembershipRequest);
router.patch('/:masjidId/members/:userId/role', isMasjidAdmin, masjidController.updateMemberRole);
router.post('/:masjidId/approve', isMasjidAdmin, masjidController.approveMembership);
router.post('/:masjidId/reject', isMasjidAdmin, masjidController.rejectMembership);

module.exports = router;
