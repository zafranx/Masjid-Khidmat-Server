const express = require('express');
const router = express.Router();
const electionController = require('../controllers/electionController');
const { protect, isMasjidAdmin, canVote } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { voteLimiter } = require('../middleware/rateLimiter');
const {
  createElectionSchema,
  addCandidateSchema,
  addVotersSchema,
  castVoteSchema
} = require('../validators/electionValidator');

// All routes are protected
router.use(protect);

// Get elections
router.get('/:masjidId', electionController.getElections);
router.get('/:masjidId/:electionId', electionController.getElection);
router.get('/:masjidId/:electionId/results', electionController.getResults);

// Verify vote
router.get('/verify/:voteHash', electionController.verifyVote);

// Cast vote (with rate limiting for extra security)
router.post(
  '/:masjidId/:electionId/vote',
  voteLimiter,
  canVote,
  validate(castVoteSchema),
  electionController.castVote
);

// Admin routes
router.post(
  '/:masjidId',
  isMasjidAdmin,
  validate(createElectionSchema),
  electionController.createElection
);

router.post(
  '/:masjidId/:electionId/candidates',
  isMasjidAdmin,
  validate(addCandidateSchema),
  electionController.addCandidate
);

router.delete(
  '/:masjidId/:electionId/candidates/:candidateId',
  isMasjidAdmin,
  electionController.removeCandidate
);

router.post(
  '/:masjidId/:electionId/voters',
  isMasjidAdmin,
  validate(addVotersSchema),
  electionController.addVoters
);

router.post(
  '/:masjidId/:electionId/voters/all',
  isMasjidAdmin,
  electionController.addAllMembersAsVoters
);

router.post('/:masjidId/:electionId/start', isMasjidAdmin, electionController.startElection);
router.post('/:masjidId/:electionId/end', isMasjidAdmin, electionController.endElection);

module.exports = router;
