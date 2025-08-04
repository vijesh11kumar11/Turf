const express = require('express');
const router = express.Router();
const { ownerProfileUpload } = require('../middleware/upload');
const authenticate = require('../middleware/authenticate');
const ownerController = require('../controllers/ownerController');


router.post(
  '/profile-setup',
  authenticate,
  ownerProfileUpload.fields([
    { name: 'gstDoc', maxCount: 1 },
    { name: 'landDoc', maxCount: 1 },
    { name: 'profilePhoto', maxCount: 1 },
  ]),
  ownerController.profileSetup
);


// Search verified owners
router.get('/search', ownerController.searchVerifiedOwners);


module.exports = router;
