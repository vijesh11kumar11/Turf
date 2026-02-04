require('dotenv').config();
const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Owner = require('../models/Owner');

/**
 * TEST: Verify Category Preservation Fix
 * 
 * This test will verify that after the fix:
 * 1. Setting offpeak CLOSE rules → saves correctly
 * 2. Setting evening PRICE rules → preserves offpeak rules
 * 3. All categories coexist in database
 */

async function testCategoryPreservationFix() {
  try {
    console.log('🔄 Connecting to MongoDB...\n');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }

    console.log(`👤 Owner: ${owner.username} (${owner.ownerId})\n`);

    const TODAY = '2026-02-04';

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🧪 CATEGORY PRESERVATION FIX - VERIFICATION TEST');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    console.log('📋 TEST INSTRUCTIONS:');
    console.log('  1. Open CreateSlots screen in Today mode');
    console.log('  2. Select badminton sport');
    console.log('  3. Set base price ₹300 → Save Changes');
    console.log('  4. Set offpeak CLOSE (1-6 AM) → Save Changes');
    console.log('  5. Set evening PRICE ₹1333 (6 PM-12 AM) → Save Changes');
    console.log('  6. Run this test to verify all rules exist\n');

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    console.log('Waiting 5 seconds for you to complete the workflow...\n');
    
    // Wait for user to complete workflow
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Check database state
    console.log('🔍 CHECKING DATABASE STATE:');
    console.log('───────────────────────────────────────────────────────────────────────────');
    
    const allRules = await SlotRule.find({
      owner: owner._id,
      'metadata.date': TODAY
    }).lean();

    console.log(`Total SlotRules: ${allRules.length}\n`);

    if (allRules.length === 0) {
      console.log('  ⚠️  NO RULES FOUND');
      console.log('  Please complete the workflow steps above first.\n');
      await mongoose.disconnect();
      return;
    }

    // Analyze by category
    const byCategory = {};
    const byAction = {};
    
    allRules.forEach(r => {
      const cat = r.metadata?.category || 'unknown';
      const action = r.action || 'unknown';
      
      byCategory[cat] = (byCategory[cat] || 0) + 1;
      byAction[action] = (byAction[action] || 0) + 1;
    });

    console.log('  By Category:');
    Object.entries(byCategory).forEach(([cat, count]) => {
      const expected = cat === 'base' ? 6 : cat === 'offpeak' ? 4 : cat === 'evening' ? 6 : '?';
      const status = count === expected ? '✅' : '❌';
      console.log(`    ${status} ${cat}: ${count} rules (expected: ${expected})`);
    });

    console.log('\n  By Action:');
    Object.entries(byAction).forEach(([action, count]) => {
      console.log(`    ${action}: ${count} rules`);
    });

    // Detailed rule check
    console.log('\n  Detailed Rules:');
    allRules.forEach((r, i) => {
      const cat = r.metadata?.category || 'unknown';
      const timeRanges = r.time_ranges?.length || 0;
      const price = r.price ? `₹${r.price}` : 'N/A';
      console.log(`    ${i + 1}. ${cat.padEnd(10)} | ${r.action.padEnd(5)} | ${price.padEnd(10)} | ${timeRanges} ranges`);
    });

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ VERIFICATION RESULTS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    const hasBase = byCategory['base'] === 6;
    const hasOffpeak = byCategory['offpeak'] >= 4; // May have more if durations differ
    const hasEvening = byCategory['evening'] >= 6;

    console.log(`  ${hasBase ? '✅' : '❌'} Base category: ${byCategory['base'] || 0}/6 rules`);
    console.log(`  ${hasOffpeak ? '✅' : '❌'} Offpeak category: ${byCategory['offpeak'] || 0}/4+ rules`);
    console.log(`  ${hasEvening ? '✅' : '❌'} Evening category: ${byCategory['evening'] || 0}/6+ rules`);

    const allCategoriesExist = hasBase && hasOffpeak && hasEvening;

    if (allCategoriesExist) {
      console.log('\n🎉 SUCCESS! All categories preserved correctly!');
      console.log('   The category preservation fix is working! ✅\n');
    } else {
      console.log('\n❌ FAILED! Some categories missing!');
      console.log('   Expected: base (6), offpeak (4+), evening (6+)');
      console.log(`   Got: base (${byCategory['base'] || 0}), offpeak (${byCategory['offpeak'] || 0}), evening (${byCategory['evening'] || 0})\n`);
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    await mongoose.disconnect();
  } catch (error) {
    console.error('❌ Test error:', error);
    process.exit(1);
  }
}

testCategoryPreservationFix();
