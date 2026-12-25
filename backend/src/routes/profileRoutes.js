const express = require('express');
const {
  getMyProfile,
  updateMyProfile,
  getUserProfile,
  getUserPosts,
  listStudentDirectory,
  toggleBlockUser,
  toggleMuteUser,
  getSafetyList
} = require('../controllers/profileController');
const {
  toggleFollowUser,
  getUserFollowers,
  getUserFollowing,
  getFollowStatus
} = require('../controllers/followController');
const { requireAuth, requireVerified } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(requireAuth, requireVerified);

// Active student's profile
router.get('/me', requireAuth, getMyProfile);
router.patch('/me', requireAuth, updateMyProfile);
router.get('/safety/list', requireAuth, getSafetyList);

// Student directory
router.get('/directory/students', requireAuth, listStudentDirectory);

// Social Following (EPIC-010)
router.post('/:id/follow', requireAuth, toggleFollowUser);
router.get('/:id/followers', requireAuth, getUserFollowers);
router.get('/:id/following', requireAuth, getUserFollowing);
router.get('/:id/follow-status', requireAuth, getFollowStatus);

// Safety: Block & Mute
router.post('/:id/block', requireAuth, toggleBlockUser);
router.post('/:id/mute', requireAuth, toggleMuteUser);

// Public student profile & past posts
router.get('/:id/posts', requireAuth, getUserPosts);
router.get('/:id', requireAuth, getUserProfile);

module.exports = router;
