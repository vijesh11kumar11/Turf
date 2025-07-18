const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/authController');

router.post('/send-otp', AuthController.sendOtp);
router.post('/verify-otp', AuthController.verifyOtp);

module.exports = router;
