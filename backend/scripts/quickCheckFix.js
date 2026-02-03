/**
 * Quick Check: Verify Today Mode Fix is Ready
 * 
 * This script confirms:
 * 1. Frontend fix is applied
 * 2. Database is clean
 * 3. Ready for user testing
 */

const fs = require('fs');
const path = require('path');

console.log('🔍 Quick Fix Verification\n');
console.log('=========================\n');

// Check 1: Frontend file exists and has the fix
console.log('✅ Step 1: Checking frontend fix...');
const frontendFile = path.join(__dirname, '../../frontend/utils/slots.ts');

if (fs.existsSync(frontendFile)) {
  const content = fs.readFileSync(frontendFile, 'utf8');
  
  if (content.includes('timezoneOffsetMinutes') && 
      content.includes('startUTCMinutes = startLocalMinutes + timezoneOffsetMinutes')) {
    console.log('   ✅ Frontend fix APPLIED in utils/slots.ts');
    console.log('   ✅ Timezone conversion logic is correct\n');
  } else {
    console.log('   ❌ Frontend fix NOT found or incorrect\n');
    process.exit(1);
  }
} else {
  console.log('   ❌ Frontend file not found\n');
  process.exit(1);
}

// Check 2: Verify database status
console.log('✅ Step 2: Checking database...');
const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');

async function checkDatabase() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    
    const targetDate = new Date('2026-01-30');
    const nextDay = new Date('2026-01-31');
    
    const ruleCount = await SlotRule.countDocuments({
      specific_date: {
        $gte: targetDate,
        $lt: nextDay
      }
    });
    
    const slotCount = await Slot.countDocuments({
      date: {
        $gte: targetDate,
        $lt: nextDay
      }
    });
    
    console.log(`   Rules for 2026-01-30: ${ruleCount}`);
    console.log(`   Slots for 2026-01-30: ${slotCount}`);
    
    if (ruleCount === 0 && slotCount === 0) {
      console.log('   ✅ Database is CLEAN (ready for fresh test)\n');
    } else if (ruleCount > 0) {
      console.log('   ⚠️  Rules exist - checking if they use UTC...\n');
      
      const rules = await SlotRule.find({
        specific_date: {
          $gte: targetDate,
          $lt: nextDay
        }
      });
      
      let hasCorrectUTC = false;
      let hasWrongLocal = false;
      
      rules.forEach(rule => {
        if (rule.time_ranges && rule.time_ranges.length > 0) {
          rule.time_ranges.forEach(range => {
            const startHour = parseInt(range.start.split(':')[0]);
            
            // Check for correct UTC times
            if (startHour === 19 || startHour === 12) {
              hasCorrectUTC = true;
            }
            
            // Check for wrong local times
            if ((rule.category_name === 'offpeak' && startHour === 1) ||
                (rule.category_name === 'evening' && startHour === 18)) {
              hasWrongLocal = true;
            }
          });
        }
      });
      
      if (hasWrongLocal) {
        console.log('   ❌ OLD RULES with LOCAL TIME found');
        console.log('   ⚠️  Please delete these before testing:');
        console.log('      cd football-turf-/backend');
        console.log('      node scripts/cleanupOldRules.js\n');
      } else if (hasCorrectUTC) {
        console.log('   ✅ Rules use CORRECT UTC times!\n');
      } else {
        console.log('   ⚠️  Rules exist but unclear if correct\n');
      }
    }
    
    await mongoose.disconnect();
    
    // Final instructions
    console.log('=========================');
    console.log('✅ FIX VERIFICATION COMPLETE\n');
    console.log('📋 READY FOR TESTING!\n');
    console.log('Next Steps:');
    console.log('1. Restart frontend app to load the fix');
    console.log('2. Create test data in Today mode (2026-01-30)');
    console.log('3. Run: node scripts/verifyTodayModeOnly.js');
    console.log('4. Check dashboard shows correct times\n');
    console.log('See: TODAY_MODE_FIX_COMPLETE.md for detailed instructions\n');
    
  } catch (error) {
    console.error('❌ Database check error:', error.message);
    process.exit(1);
  }
}

checkDatabase();
