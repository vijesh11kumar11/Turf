// const express = require('express');
// const router = express.Router();
// const upload = require('../middleware/upload');
// const authenticate = require('../middleware/authenticate');
// const ownerController = require('../controllers/ownerController');

// router.post(
//   '/profile-setup',
//   authenticate,
//   upload.fields([
//     { name: 'gstDoc', maxCount: 1 },
//     { name: 'landDoc', maxCount: 1 },
//   ]),
//   ownerController.profileSetup
// );

// module.exports = router;
const express = require('express');
const router = express.Router();
const upload = require('../middleware/upload');
const authenticate = require('../middleware/authenticate');
const ownerController = require('../controllers/ownerController');

router.post(
  '/profile-setup',
  authenticate,
  upload.fields([
    { name: 'gstDoc', maxCount: 1 },
    { name: 'landDoc', maxCount: 1 },
  ]),
  ownerController.profileSetup
);

module.exports = router;
