const express = require('express');
const router = express.Router();
const AuthController = require('../controllers/authController');
const { rateLimit } = require('../middleware/rateLimit');

// Route to send OTP to the user's phone
// Rate: 5 OTP sends per 10 minutes per IP
router.post('/send-otp', rateLimit({ key: 'send-otp', windowMs: 10*60*1000, max: 5, blockDurationMs: 30*60*1000 }), AuthController.sendOtp);

// Route to verify OTP and register user or owner
// Rate: 10 verify attempts per 10 minutes per IP
router.post('/verify-otp', rateLimit({ key: 'verify-otp', windowMs: 10*60*1000, max: 10 }), AuthController.verifyOtpAndRegister);

// Route for user registration (with username, phone, email, password, and confirm password)
router.post('/register', AuthController.verifyOtpAndRegister);

// Route for checking if the username is already taken
router.get('/check-username/:username', AuthController.checkUsername);

// Route for checking if the email is already registered
router.get('/check-email/:email', AuthController.checkEmail);

// Route for login (via phone/username and password) with rate limiting
// Rate limit login attempts per IP: 20 per 15 minutes
router.post('/login', rateLimit({ key: 'login', windowMs: 15*60*1000, max: 20 }), AuthController.login);

// Owner login stricter: 10 per 15 minutes
router.post('/owner-login', rateLimit({ key: 'owner-login', windowMs: 15*60*1000, max: 10 }), AuthController.ownerLogin);

// Test endpoint to create a verified owner for development
router.post('/create-test-owner', async (req, res) => {
  try {
    const Owner = require('../models/Owner');
    const { email = 'poda@gmai.com', password = '123123', overwrite = false } = req.body;
    
    // Delete existing owner if overwrite is true
    if (overwrite) {
      await Owner.deleteMany({ 
        $or: [
          { email },
          { phone: '1234567890' },
          { username: 'TestOwner' }
        ]
      });
      console.log(`🗑️ Deleted existing owners with email: ${email} or phone: 1234567890`);
    }
    
    const testOwner = new Owner({
      ownerId: `test-owner-${Date.now()}`,
      phone: `123456${Date.now().toString().slice(-4)}`, // Unique phone number
      username: `TestOwner${Date.now().toString().slice(-4)}`,
      turfName: 'Test Turf',
      email,
      password,
      address: 'Test Address',
      gst: 'TEST123456',
      verified: true, // Mark as verified
      role: 'owner'
    });

    await testOwner.save();
    console.log(`✅ Test owner created: ${email} (verified: ${testOwner.verified})`);
    
    res.json({ 
      success: true, 
      message: 'Test owner created successfully',
      owner: {
        email: testOwner.email,
        ownerId: testOwner.ownerId,
        verified: testOwner.verified,
        phone: testOwner.phone,
        username: testOwner.username
      }
    });
  } catch (error) {
    console.error('Error creating test owner:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message || 'Failed to create test owner' 
    });
  }
});

// Test endpoint to clear user authentication data
router.post('/clear-auth-data', async (req, res) => {
  try {
    res.json({ 
      success: true, 
      message: 'Clear auth data from your app storage',
      instructions: 'Clear AsyncStorage and reload the app'
    });
  } catch (error) {
    console.error('Error clearing auth data:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message || 'Failed to clear auth data' 
    });
  }
});

// Server status endpoint
router.get('/status', async (req, res) => {
  try {
    res.json({ 
      success: true, 
      message: 'Backend server is running',
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development'
    });
  } catch (error) {
    console.error('Error getting server status:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message || 'Server status check failed' 
    });
  }
});

module.exports = router;
