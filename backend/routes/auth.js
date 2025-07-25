const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/authController');

// Route to send OTP to the user's phone
router.post('/send-otp', AuthController.sendOtp);

// Route to verify OTP and register user or owner
router.post('/verify-otp', AuthController.verifyOtpAndRegister);

// Route for user registration (with username, phone, email, password, and confirm password)
router.post('/register', AuthController.verifyOtpAndRegister);

// Route for checking if the username is already taken
router.get('/check-username/:username', AuthController.checkUsername);

// Route for login (via phone/username and password)
router.post('/login', AuthController.login);

module.exports = router;
