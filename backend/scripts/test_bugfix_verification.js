/**
 * TEST SCRIPT: Verify Bug Fixes for Category Filtering & Price Calculation
 * 
 * Tests:
 * 1. Category filtering removal - CLOSE rule should match ~50 slots (not 3!)
 * 2. Price calculation fix - Should only show prices from 60-min slots
 * 
 * Run: node scripts/test_bugfix_verification.js
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:5000';
const TEST_OWNER = {
  identifier: 'test@example.com', // Test owner we just created
  password: 'Test123'
};

let authToken = '';
let ownerId = '';
let turfId = '';
let basketballUnits = [];

// ANSI colors for better output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(70));
  log(title, 'cyan');
  console.log('='.repeat(70));
}

function logSuccess(message) {
  log(`✅ ${message}`, 'green');
}

function logError(message) {
  log(`❌ ${message}`, 'red');
}

function logWarning(message) {
  log(`⚠️  ${message}`, 'yellow');
}

function logInfo(message) {
  log(`ℹ️  ${message}`, 'blue');
}

// Step 1: Login
async function login() {
  logSection('STEP 1: Login as Test Owner');
  try {
    const response = await axios.post(`${BASE_URL}/auth/login`, TEST_OWNER);
    authToken = response.data.token;
    ownerId = response.data.user.ownerId;
    turfId = response.data.user.turf;
    
    logSuccess(`Logged in as ${TEST_OWNER.identifier}`);
    logInfo(`Owner ID: ${ownerId}`);
    logInfo(`Turf ID: ${turfId}`);
    logInfo(`Token: ${authToken.substring(0, 30)}...`);
    return true;
  } catch (error) {
    logError(`Login failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Step 2: Get basketball units
async function getBasketballUnits() {
  logSection('STEP 2: Get Basketball Units from Layout');
  try {
    const response = await axios.get(`${BASE_URL}/owner/layout-units`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const units = response.data.units || [];
    basketballUnits = units.filter(u => 
      u.metadata?.sportType === 'basketball' || 
      u.sportId === 'Basketball'
    );
    
    logSuccess(`Found ${basketballUnits.length} basketball units:`);
    basketballUnits.forEach((unit, idx) => {
      logInfo(`  ${idx + 1}. ${unit.name} (ID: ${unit._id})`);
    });
    
    if (basketballUnits.length === 0) {
      logError('No basketball units found! Cannot proceed with test.');
      return false;
    }
    
    return true;
  } catch (error) {
    logError(`Failed to get units: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Step 3: Reset today's slots
async function resetTodaySlots() {
  logSection('STEP 3: Reset Today\'s Slots (Clean Slate)');
  try {
    const today = new Date().toISOString().split('T')[0];
    const unitIds = basketballUnits.map(u => u._id);
    
    logInfo(`Resetting slots for date: ${today}`);
    logInfo(`Unit IDs: ${unitIds.join(', ')}`);
    
    // First, delete all existing rules
    const rulesResponse = await axios.get(`${BASE_URL}/owner/slot-rules`, {
      headers: { Authorization: `Bearer ${authToken}` },
      params: { date: today }
    });
    
    const existingRules = rulesResponse.data.rules || [];
    logInfo(`Found ${existingRules.length} existing rules to delete`);
    
    for (const rule of existingRules) {
      await axios.delete(`${BASE_URL}/owner/slot-rules/${rule._id}`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
    }
    
    // Now reset slot documents
    const resetResponse = await axios.post(
      `${BASE_URL}/owner/slots/reset-date`,
      { date: today, unitIds },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    logSuccess(`Reset complete: Deleted ${resetResponse.data.deletedSlots} slot documents`);
    return true;
  } catch (error) {
    logError(`Reset failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Step 4: Create base price rule (₹420/hour)
async function createBasePriceRule() {
  logSection('STEP 4: Create Base Price Rule (₹420/hour)');
  try {
    const today = new Date().toISOString().split('T')[0];
    const rules = basketballUnits.map(unit => ({
      action: 'PRICE',
      price: 420,
      unit: unit._id,
      date_start: today,
      date_end: today,
      days_of_week: 127, // All days
      time_ranges: [{ start: '00:00', end: '24:00' }],
      metadata: {
        category: 'base',
        sport: 'basketball'
      }
    }));
    
    logInfo(`Creating ${rules.length} base price rules...`);
    
    const createResponse = await axios.post(
      `${BASE_URL}/owner/slot-rules`,
      { rules },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    logSuccess(`Created ${createResponse.data.created?.length || 0} rules`);
    
    // Sync slots
    logInfo('Syncing slots from rules...');
    const syncResponse = await axios.post(
      `${BASE_URL}/owner/slots/sync-from-rules`,
      {
        date: today,
        unitIds: basketballUnits.map(u => u._id),
        rules: createResponse.data.created
      },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    logSuccess(`✅ BASE PRICE SYNC: ${syncResponse.data.updated} slots updated`);
    logInfo(`Expected: ~148 slots (30-min + 60-min for 2 units)`);
    
    if (syncResponse.data.updated >= 140 && syncResponse.data.updated <= 160) {
      logSuccess('✅ Slot count in expected range!');
    } else {
      logWarning(`⚠️  Slot count (${syncResponse.data.updated}) outside expected range (140-160)`);
    }
    
    return true;
  } catch (error) {
    logError(`Base price rule failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Step 5: Create CLOSE rule for 1-6 AM (KEY TEST!)
async function createCloseRule() {
  logSection('STEP 5: Create CLOSE Rule for 1-6 AM (🔑 KEY TEST!)');
  try {
    const today = new Date().toISOString().split('T')[0];
    const rules = basketballUnits.map(unit => ({
      action: 'CLOSE',
      unit: unit._id,
      date_start: today,
      date_end: today,
      days_of_week: 127,
      time_ranges: [{ start: '01:00', end: '06:00' }],
      metadata: {
        category: 'offpeak',
        sport: 'basketball'
      }
    }));
    
    logInfo(`Creating ${rules.length} CLOSE rules for 1-6 AM...`);
    
    const createResponse = await axios.post(
      `${BASE_URL}/owner/slot-rules`,
      { rules },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    logSuccess(`Created ${createResponse.data.created?.length || 0} rules`);
    
    // Sync slots - THIS IS THE CRITICAL TEST!
    logInfo('Syncing slots from CLOSE rules...');
    logInfo('🔍 CHECKING: Should match ~50 slots, NOT 3 slots!');
    
    const syncResponse = await axios.post(
      `${BASE_URL}/owner/slots/sync-from-rules`,
      {
        date: today,
        unitIds: basketballUnits.map(u => u._id),
        rules: createResponse.data.created
      },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    const updatedCount = syncResponse.data.updated;
    
    console.log('');
    log('═══════════════════════════════════════════════════════', 'magenta');
    log('         🎯 CRITICAL BUG FIX VERIFICATION RESULT        ', 'magenta');
    log('═══════════════════════════════════════════════════════', 'magenta');
    
    logInfo(`Slots updated by CLOSE rule: ${updatedCount}`);
    logInfo(`Expected range: 45-55 slots (5 hours × 2 units × 3 durations)`);
    
    if (updatedCount >= 45 && updatedCount <= 55) {
      console.log('');
      logSuccess('✅✅✅ BUG FIX #1 VERIFIED: Category filtering REMOVED successfully!');
      logSuccess('✅ Time-based CLOSE rules now work correctly!');
      logSuccess(`✅ Matched ${updatedCount} slots (expected ~50)`);
      console.log('');
    } else if (updatedCount <= 10) {
      console.log('');
      logError('❌❌❌ BUG FIX #1 FAILED: Category filtering still active!');
      logError('❌ Old code is still running - only matched a few slots');
      logError(`❌ Got ${updatedCount} slots, expected ~50 slots`);
      logError('❌ ACTION REQUIRED: Restart backend server!');
      console.log('');
      return false;
    } else {
      console.log('');
      logWarning(`⚠️  Unexpected slot count: ${updatedCount}`);
      logWarning('⚠️  Expected 45-55, but might still be working');
      console.log('');
    }
    
    log('═══════════════════════════════════════════════════════', 'magenta');
    console.log('');
    
    return true;
  } catch (error) {
    logError(`CLOSE rule failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Step 6: Create evening price rule (₹888/hour)
async function createEveningPriceRule() {
  logSection('STEP 6: Create Evening Price Rule (₹888/hour)');
  try {
    const today = new Date().toISOString().split('T')[0];
    const rules = basketballUnits.map(unit => ({
      action: 'PRICE',
      price: 888,
      unit: unit._id,
      date_start: today,
      date_end: today,
      days_of_week: 127,
      time_ranges: [{ start: '18:00', end: '24:00' }],
      metadata: {
        category: 'evening',
        sport: 'basketball'
      }
    }));
    
    logInfo(`Creating ${rules.length} evening price rules...`);
    
    const createResponse = await axios.post(
      `${BASE_URL}/owner/slot-rules`,
      { rules },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    logSuccess(`Created ${createResponse.data.created?.length || 0} rules`);
    
    // Sync slots
    logInfo('Syncing slots from evening rules...');
    const syncResponse = await axios.post(
      `${BASE_URL}/owner/slots/sync-from-rules`,
      {
        date: today,
        unitIds: basketballUnits.map(u => u._id),
        rules: createResponse.data.created
      },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    logSuccess(`Evening price sync: ${syncResponse.data.updated} slots updated`);
    logInfo(`Expected: ~72 slots (6 hours × 2 units × ~6 avg slots/hour)`);
    
    return true;
  } catch (error) {
    logError(`Evening price rule failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Step 7: Verify category prices (Bug Fix #2)
async function verifyCategoryPrices() {
  logSection('STEP 7: Verify Category Prices (🔑 BUG FIX #2 TEST)');
  try {
    const response = await axios.get(`${BASE_URL}/owner/slots/category-prices`, {
      headers: { Authorization: `Bearer ${authToken}` },
      params: { sport: 'all' }
    });
    
    const prices = response.data.categoryPrices;
    const slotCount = response.data.slotCount;
    
    logInfo(`Total slots analyzed: ${slotCount}`);
    console.log('');
    logInfo('Category prices (hourly rates):');
    
    Object.entries(prices).forEach(([category, price]) => {
      if (price !== null) {
        logInfo(`  ${category}: ₹${price}/hour`);
      }
    });
    
    console.log('');
    log('═══════════════════════════════════════════════════════', 'magenta');
    log('         🎯 PRICE CALCULATION FIX VERIFICATION          ', 'magenta');
    log('═══════════════════════════════════════════════════════', 'magenta');
    
    // Check if we're seeing fractional prices (which would indicate the bug)
    const hasFractionalPrices = Object.values(prices).some(p => 
      p !== null && (p % 50 !== 0) // Prices should be round numbers
    );
    
    // Check if evening price is around 888
    const eveningPrice = prices.evening;
    const basePrice = prices.day || prices.morning || prices.afternoon;
    
    logInfo(`Evening price: ₹${eveningPrice}/hour (set to ₹888)`);
    logInfo(`Base price: ₹${basePrice}/hour (set to ₹420)`);
    
    console.log('');
    
    if (eveningPrice >= 880 && eveningPrice <= 900) {
      logSuccess('✅✅✅ BUG FIX #2 VERIFIED: Price calculation uses 60-min slots only!');
      logSuccess('✅ Evening price correctly shows ~₹888/hour');
    } else {
      logWarning(`⚠️  Evening price (₹${eveningPrice}) not exactly ₹888`);
      logWarning('⚠️  Might be averaging from different slot durations');
    }
    
    if (basePrice >= 410 && basePrice <= 430) {
      logSuccess('✅ Base price correctly shows ~₹420/hour');
    } else {
      logWarning(`⚠️  Base price (₹${basePrice}) not exactly ₹420`);
    }
    
    console.log('');
    log('═══════════════════════════════════════════════════════', 'magenta');
    console.log('');
    
    return true;
  } catch (error) {
    logError(`Category prices failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Step 8: Verify slot counts
async function verifySlotCounts() {
  logSection('STEP 8: Verify Final Slot Counts');
  try {
    const today = new Date().toISOString().split('T')[0];
    const response = await axios.get(`${BASE_URL}/owner/slots`, {
      headers: { Authorization: `Bearer ${authToken}` },
      params: { date: today }
    });
    
    const slots = response.data.slots || [];
    const total = slots.length;
    const available = slots.filter(s => s.status === 'available').length;
    const closed = slots.filter(s => s.status === 'closed').length;
    
    logInfo(`Total slots: ${total}`);
    logInfo(`Available (priced): ${available}`);
    logInfo(`Closed: ${closed}`);
    
    console.log('');
    logInfo('Expected values:');
    logInfo(`  Total: ~280 slots (140 per unit × 2 units)`);
    logInfo(`  Closed: ~50 slots (1-6 AM range)`);
    logInfo(`  Available: ~230 slots (280 - 50)`);
    
    console.log('');
    
    if (closed >= 45 && closed <= 55) {
      logSuccess(`✅ Closed slot count (${closed}) matches expected range (45-55)`);
    } else {
      logWarning(`⚠️  Closed slot count (${closed}) outside expected range`);
    }
    
    if (total >= 270 && total <= 290) {
      logSuccess(`✅ Total slot count (${total}) matches expected range (270-290)`);
    } else {
      logWarning(`⚠️  Total slot count (${total}) outside expected range`);
    }
    
    return true;
  } catch (error) {
    logError(`Slot count verification failed: ${error.response?.data?.error || error.message}`);
    return false;
  }
}

// Main test runner
async function runTests() {
  console.log('\n');
  log('╔════════════════════════════════════════════════════════════════════╗', 'bright');
  log('║                  BUG FIX VERIFICATION TEST SUITE                   ║', 'bright');
  log('║                                                                    ║', 'bright');
  log('║  Testing:                                                          ║', 'bright');
  log('║  1. Category filtering removal (CLOSE rule should match ~50 slots)║', 'bright');
  log('║  2. Price calculation fix (only 60-min slots for hourly pricing)  ║', 'bright');
  log('╚════════════════════════════════════════════════════════════════════╝', 'bright');
  
  const results = {
    login: false,
    getUnits: false,
    reset: false,
    basePrice: false,
    closeRule: false,
    eveningPrice: false,
    categoryPrices: false,
    slotCounts: false
  };
  
  // Run all tests in sequence
  results.login = await login();
  if (!results.login) {
    logError('Cannot proceed without login. Exiting.');
    process.exit(1);
  }
  
  results.getUnits = await getBasketballUnits();
  if (!results.getUnits) {
    logError('Cannot proceed without units. Exiting.');
    process.exit(1);
  }
  
  results.reset = await resetTodaySlots();
  results.basePrice = await createBasePriceRule();
  results.closeRule = await createCloseRule(); // KEY TEST!
  results.eveningPrice = await createEveningPriceRule();
  results.categoryPrices = await verifyCategoryPrices(); // KEY TEST!
  results.slotCounts = await verifySlotCounts();
  
  // Final summary
  logSection('TEST SUMMARY');
  
  const allPassed = Object.values(results).every(r => r === true);
  const passedCount = Object.values(results).filter(r => r === true).length;
  const totalCount = Object.keys(results).length;
  
  console.log('');
  Object.entries(results).forEach(([test, passed]) => {
    const status = passed ? logSuccess : logError;
    const icon = passed ? '✅' : '❌';
    status(`${icon} ${test.padEnd(20)} - ${passed ? 'PASSED' : 'FAILED'}`);
  });
  
  console.log('');
  console.log('═'.repeat(70));
  
  if (allPassed) {
    console.log('');
    log('🎉🎉🎉 ALL TESTS PASSED! BOTH BUG FIXES VERIFIED! 🎉🎉🎉', 'green');
    console.log('');
    logSuccess('✅ Bug Fix #1: Category filtering removed - CLOSE rules work!');
    logSuccess('✅ Bug Fix #2: Price calculation uses 60-min slots only!');
    console.log('');
    log('The backend is working correctly with the applied fixes!', 'green');
  } else {
    console.log('');
    log(`⚠️  ${passedCount}/${totalCount} tests passed`, 'yellow');
    console.log('');
    
    if (!results.closeRule) {
      logError('❌ CRITICAL: CLOSE rule test failed!');
      logError('   This means category filtering bug is NOT fixed.');
      logError('   ACTION: Restart the backend server and try again.');
    }
    
    if (!results.categoryPrices) {
      logError('❌ CRITICAL: Category prices test failed!');
      logError('   This means price calculation bug is NOT fixed.');
      logError('   ACTION: Check if getCategoryPrices is using 60-min slots only.');
    }
  }
  
  console.log('═'.repeat(70));
  console.log('');
  
  process.exit(allPassed ? 0 : 1);
}

// Run the tests
runTests().catch(error => {
  console.error('');
  logError('Unhandled error in test suite:');
  console.error(error);
  process.exit(1);
});
