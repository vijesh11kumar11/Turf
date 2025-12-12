const express = require('express');
const router = express.Router();
const bookingPolicyController = require('../controllers/bookingPolicyController');
const authenticate = require('../middleware/authenticate');

// Get active policy for turf/unit
router.get('/policy', authenticate, bookingPolicyController.getPolicy);

// Create/update policy
router.post('/policy', authenticate, bookingPolicyController.upsertPolicy);

// List all policies
router.get('/policies', authenticate, bookingPolicyController.listPolicies);

// Delete policy
router.delete('/policy/:id', authenticate, bookingPolicyController.deletePolicy);

module.exports = router;
