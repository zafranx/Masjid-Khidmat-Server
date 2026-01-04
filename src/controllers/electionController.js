const mongoose = require('mongoose');
const { Election, Vote, User } = require('../models');
const { notifyMasjidMembers, createNotification } = require('../services/notificationService');
const { generateElectionMessage, generateWhatsAppURL } = require('../services/whatsappService');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { generateVoteHash } = require('../utils/helpers');

// @desc    Create election
// @route   POST /api/v1/elections/:masjidId
// @access  Private (Admin only)
exports.createElection = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { title, description, position, startDate, endDate, settings } = req.body;

  const election = await Election.create({
    masjid: masjidId,
    title,
    description,
    position,
    startDate,
    endDate,
    settings,
    createdBy: req.user._id,
    status: 'draft'
  });

  res.status(201).json({
    success: true,
    message: 'Election created successfully',
    data: election
  });
});

// @desc    Get elections
// @route   GET /api/v1/elections/:masjidId
// @access  Private
exports.getElections = catchAsync(async (req, res, next) => {
  const { masjidId } = req.params;
  const { status } = req.query;

  const query = { masjid: masjidId };
  if (status) query.status = status;

  const elections = await Election.find(query)
    .sort({ createdAt: -1 })
    .select('-eligibleVoters');

  res.status(200).json({
    success: true,
    data: elections
  });
});

// @desc    Get election details
// @route   GET /api/v1/elections/:masjidId/:electionId
// @access  Private
exports.getElection = catchAsync(async (req, res, next) => {
  const { electionId } = req.params;

  const election = await Election.findById(electionId)
    .populate('candidates.user', 'name phone');

  if (!election) {
    return next(new AppError('Election not found', 404));
  }

  // Check if user has voted
  const hasVoted = await Vote.exists({
    election: electionId,
    voter: req.user._id
  });

  // Check if user is eligible
  const isEligible = election.eligibleVoters.includes(req.user._id);

  // Hide vote counts if live results not allowed
  const electionData = election.toObject();
  if (!election.settings.showLiveResults && election.status === 'active') {
    electionData.candidates = electionData.candidates.map(c => ({
      ...c,
      voteCount: undefined
    }));
  }

  res.status(200).json({
    success: true,
    data: {
      ...electionData,
      hasVoted,
      isEligible
    }
  });
});

// @desc    Add candidate
// @route   POST /api/v1/elections/:masjidId/:electionId/candidates
// @access  Private (Admin only)
exports.addCandidate = catchAsync(async (req, res, next) => {
  const { electionId } = req.params;
  const { name, userId, description, photo } = req.body;

  const election = await Election.findById(electionId);
  if (!election) {
    return next(new AppError('Election not found', 404));
  }

  if (election.status !== 'draft' && election.status !== 'upcoming') {
    return next(new AppError('Cannot add candidates to active or ended elections', 400));
  }

  election.candidates.push({
    name,
    user: userId,
    description,
    photo,
    voteCount: 0
  });

  await election.save();

  res.status(200).json({
    success: true,
    message: 'Candidate added successfully',
    data: election.candidates
  });
});

// @desc    Remove candidate
// @route   DELETE /api/v1/elections/:masjidId/:electionId/candidates/:candidateId
// @access  Private (Admin only)
exports.removeCandidate = catchAsync(async (req, res, next) => {
  const { electionId, candidateId } = req.params;

  const election = await Election.findById(electionId);
  if (!election) {
    return next(new AppError('Election not found', 404));
  }

  if (election.status !== 'draft' && election.status !== 'upcoming') {
    return next(new AppError('Cannot remove candidates from active or ended elections', 400));
  }

  election.candidates = election.candidates.filter(
    c => c._id.toString() !== candidateId
  );

  await election.save();

  res.status(200).json({
    success: true,
    message: 'Candidate removed successfully'
  });
});

// @desc    Add eligible voters
// @route   POST /api/v1/elections/:masjidId/:electionId/voters
// @access  Private (Admin only)
exports.addVoters = catchAsync(async (req, res, next) => {
  const { electionId, masjidId } = req.params;
  const { voterIds } = req.body;

  const election = await Election.findById(electionId);
  if (!election) {
    return next(new AppError('Election not found', 404));
  }

  // Verify all voters are members of this masjid
  const users = await User.find({
    _id: { $in: voterIds },
    'memberships.masjid': masjidId,
    'memberships.status': 'verified'
  });

  if (users.length !== voterIds.length) {
    return next(new AppError('Some voters are not verified members of this masjid', 400));
  }

  // Add voters (avoiding duplicates)
  const existingVoters = new Set(election.eligibleVoters.map(v => v.toString()));
  voterIds.forEach(id => {
    if (!existingVoters.has(id)) {
      election.eligibleVoters.push(id);
    }
  });

  // Update isVoter flag for these users
  await User.updateMany(
    { _id: { $in: voterIds }, 'memberships.masjid': masjidId },
    { $set: { 'memberships.$.isVoter': true } }
  );

  await election.save();

  res.status(200).json({
    success: true,
    message: `${voterIds.length} voters added successfully`,
    totalVoters: election.eligibleVoters.length
  });
});

// @desc    Add all verified members as voters
// @route   POST /api/v1/elections/:masjidId/:electionId/voters/all
// @access  Private (Admin only)
exports.addAllMembersAsVoters = catchAsync(async (req, res, next) => {
  const { electionId, masjidId } = req.params;

  const election = await Election.findById(electionId);
  if (!election) {
    return next(new AppError('Election not found', 404));
  }

  // Get all verified members
  const members = await User.find({
    'memberships.masjid': masjidId,
    'memberships.status': 'verified'
  }).select('_id');

  const voterIds = members.map(m => m._id);
  election.eligibleVoters = voterIds;

  // Update isVoter flag
  await User.updateMany(
    { 'memberships.masjid': masjidId, 'memberships.status': 'verified' },
    { $set: { 'memberships.$.isVoter': true } }
  );

  await election.save();

  res.status(200).json({
    success: true,
    message: `${voterIds.length} members added as voters`,
    totalVoters: election.eligibleVoters.length
  });
});

// @desc    Start election
// @route   POST /api/v1/elections/:masjidId/:electionId/start
// @access  Private (Admin only)
exports.startElection = catchAsync(async (req, res, next) => {
  const { electionId, masjidId } = req.params;

  const election = await Election.findById(electionId).populate('masjid', 'name');
  if (!election) {
    return next(new AppError('Election not found', 404));
  }

  if (election.candidates.length < 2) {
    return next(new AppError('At least 2 candidates are required to start election', 400));
  }

  if (election.eligibleVoters.length === 0) {
    return next(new AppError('No eligible voters added', 400));
  }

  election.status = 'active';
  await election.save();

  // Notify all eligible voters
  await notifyMasjidMembers(
    masjidId,
    'election_started',
    'Election Started',
    `${election.title} is now open for voting`,
    { electionId: election._id }
  );

  res.status(200).json({
    success: true,
    message: 'Election started successfully',
    data: election
  });
});

// @desc    Cast vote (SECURE)
// @route   POST /api/v1/elections/:masjidId/:electionId/vote
// @access  Private
exports.castVote = catchAsync(async (req, res, next) => {
  const { electionId, masjidId } = req.params;
  const { candidateId } = req.body;

  // Start transaction for atomicity
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const election = await Election.findById(electionId).session(session);

    if (!election) {
      throw new AppError('Election not found', 404);
    }

    // Security Check 1: Is election active?
    if (election.status !== 'active') {
      throw new AppError('Election is not active', 400);
    }

    // Security Check 2: Is user eligible to vote?
    const isEligible = election.eligibleVoters.some(
      v => v.toString() === req.user._id.toString()
    );

    if (!isEligible) {
      throw new AppError('You are not eligible to vote in this election', 403);
    }

    // Security Check 3: Has user already voted?
    const existingVote = await Vote.findOne({
      election: electionId,
      voter: req.user._id
    }).session(session);

    if (existingVote) {
      throw new AppError('You have already voted in this election', 400);
    }

    // Security Check 4: Is candidate valid?
    const candidate = election.candidates.find(
      c => c._id.toString() === candidateId
    );

    if (!candidate) {
      throw new AppError('Invalid candidate', 400);
    }

    // Create vote with unique hash
    const vote = new Vote({
      election: electionId,
      voter: req.user._id,
      candidate: candidateId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    await vote.save({ session });

    // Increment candidate vote count atomically
    await Election.updateOne(
      { _id: electionId, 'candidates._id': candidateId },
      {
        $inc: {
          'candidates.$.voteCount': 1,
          totalVotesCast: 1
        }
      },
      { session }
    );

    await session.commitTransaction();

    // Send confirmation notification
    await createNotification({
      userId: req.user._id,
      masjidId,
      type: 'vote_confirmation',
      title: 'Vote Recorded',
      body: `Your vote for ${election.title} has been recorded successfully`,
      data: { electionId, voteHash: vote.voteHash }
    });

    res.status(200).json({
      success: true,
      message: 'Vote cast successfully',
      data: {
        voteHash: vote.voteHash,
        timestamp: vote.createdAt
      }
    });
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
});

// @desc    End election
// @route   POST /api/v1/elections/:masjidId/:electionId/end
// @access  Private (Admin only)
exports.endElection = catchAsync(async (req, res, next) => {
  const { electionId, masjidId } = req.params;

  const election = await Election.findById(electionId);
  if (!election) {
    return next(new AppError('Election not found', 404));
  }

  if (election.status !== 'active') {
    return next(new AppError('Election is not active', 400));
  }

  election.status = 'ended';

  // Determine winner
  let maxVotes = 0;
  let winner = null;

  election.candidates.forEach(candidate => {
    if (candidate.voteCount > maxVotes) {
      maxVotes = candidate.voteCount;
      winner = candidate._id;
    }
  });

  election.winner = winner;
  await election.save();

  // Notify members
  const winnerName = election.candidates.find(c => c._id.equals(winner))?.name;
  await notifyMasjidMembers(
    masjidId,
    'election_ended',
    'Election Ended',
    `${election.title} has ended. Winner: ${winnerName}`,
    { electionId: election._id }
  );

  res.status(200).json({
    success: true,
    message: 'Election ended successfully',
    data: election
  });
});

// @desc    Get election results
// @route   GET /api/v1/elections/:masjidId/:electionId/results
// @access  Private
exports.getResults = catchAsync(async (req, res, next) => {
  const { electionId } = req.params;

  const election = await Election.findById(electionId)
    .populate('candidates.user', 'name')
    .select('title position candidates totalVotesCast totalEligibleVoters status winner resultPublished');

  if (!election) {
    return next(new AppError('Election not found', 404));
  }

  // Only show results if election ended or live results enabled
  if (election.status !== 'ended' && !election.settings?.showLiveResults) {
    return next(new AppError('Results are not available yet', 400));
  }

  const turnoutPercentage = election.totalEligibleVoters > 0
    ? ((election.totalVotesCast / election.totalEligibleVoters) * 100).toFixed(2)
    : 0;

  res.status(200).json({
    success: true,
    data: {
      election,
      turnoutPercentage,
      winner: election.candidates.find(c => c._id.equals(election.winner))
    }
  });
});

// @desc    Verify vote
// @route   GET /api/v1/elections/verify/:voteHash
// @access  Private
exports.verifyVote = catchAsync(async (req, res, next) => {
  const { voteHash } = req.params;

  const vote = await Vote.findOne({ voteHash })
    .populate('election', 'title status');

  if (!vote) {
    return next(new AppError('Vote not found', 404));
  }

  // Only the voter can verify their own vote
  if (vote.voter.toString() !== req.user._id.toString()) {
    return next(new AppError('Unauthorized', 403));
  }

  res.status(200).json({
    success: true,
    message: 'Vote verified',
    data: {
      electionTitle: vote.election.title,
      votedAt: vote.createdAt,
      voteHash: vote.voteHash
    }
  });
});
