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
router.get('/user/:userId', verifyToken, communityController.getCommunityByUser); // community info for user
router.delete('/:communityId', verifyToken, communityController.deleteCommunity); // delete community (head)
router.get('/manage/mine', verifyToken, communityController.getManageCommunity); // head management view
router.post('/:communityId/role', verifyToken, communityController.setRole); // promote/demote

module.exports = router;
