const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');
const communityController = require('../controllers/communityController');

router.post('/', verifyToken, communityController.createCommunity); // create
router.get('/mine', verifyToken, communityController.myCommunity); // current user's community
router.patch('/:communityId/rename', verifyToken, communityController.renameCommunity); // head rename
router.post('/:communityId/invite', verifyToken, communityController.inviteUser); // invite
router.post('/:communityId/remove-member', verifyToken, communityController.removeMember); // remove member (head)
router.get('/:communityId/invite-status/:targetUserId', verifyToken, communityController.getInviteStatus); // invite status
router.post('/invites/:inviteId/respond', verifyToken, communityController.respondInvite); // accept/decline
router.post('/leave', verifyToken, communityController.leaveCommunity); // leave
router.get('/search', verifyToken, communityController.searchCommunities); // search by name

module.exports = router;
