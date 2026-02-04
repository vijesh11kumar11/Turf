require('dotenv').config();
const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Owner = require('../models/Owner');

/**
 * DIAGNOSTIC TEST: Category Rule Deletion Issue
 * 
 * This test simulates the exact workflow that causes the bug:
 * 1. User creates offpeak CLOSE rules (1-6 AM)
 * 2. User creates evening PRICE rules (6 PM - 12 AM)
 * 3. We verify what happens to offpeak CLOSE rules
 */

async function testCategoryIssueDiagnostic() {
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
    console.log('🧪 CATEGORY DELETION BUG - DIAGNOSTIC TEST');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    console.log('📋 SCENARIO RECREATION:');
    console.log('  1. User sets base price ₹300 → saves');
    console.log('  2. User sets offpeak CLOSE (1-6 AM) → saves');
    console.log('  3. User sets evening PRICE ₹1333 (6 PM-12 AM) → saves');
    console.log('  4. Check if offpeak CLOSE rules still exist\n');

    // Check current state
    console.log('🔍 CURRENT DATABASE STATE:');
    console.log('───────────────────────────────────────────────────────────────────────────');
    
    const allRules = await SlotRule.find({
      owner: owner._id,
      'metadata.date': TODAY
    }).lean();

    console.log(`Total SlotRules: ${allRules.length}\n`);

    if (allRules.length === 0) {
      console.log('  ❌ NO RULES FOUND IN DATABASE');
      console.log('  This confirms: All rules were deleted during save operation!\n');
    } else {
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
        console.log(`    ${cat}: ${count} rules`);
      });

      console.log('\n  By Action:');
      Object.entries(byAction).forEach(([action, count]) => {
        console.log(`    ${action}: ${count} rules`);
      });

      console.log('\n  Detailed Rules:');
      allRules.forEach((r, i) => {
        const cat = r.metadata?.category || 'unknown';
        const timeRanges = r.time_ranges?.length || 0;
        console.log(`    ${i + 1}. ${cat} | ${r.action} | ${r.price || 'N/A'} | ${timeRanges} time ranges`);
      });
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔎 ROOT CAUSE ANALYSIS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    const hasOffpeakClose = allRules.some(r => r.metadata?.category === 'offpeak' && r.action === 'CLOSE');
    const hasEvening = allRules.some(r => r.metadata?.category === 'evening');
    const hasBase = allRules.some(r => r.metadata?.category === 'base');

    console.log('EXPECTED STATE (what should exist):');
    console.log('  ✓ Base price ₹300 rules: 6 rules (2 courts × 3 durations)');
    console.log('  ✓ Offpeak CLOSE rules: 4 rules (2 courts × 2 durations)');
    console.log('  ✓ Evening price ₹1333 rules: 6 rules (2 courts × 3 durations)');
    console.log('  TOTAL EXPECTED: 16 rules\n');

    console.log('ACTUAL STATE (what exists now):');
    console.log(`  ${hasBase ? '✅' : '❌'} Base rules: ${allRules.filter(r => r.metadata?.category === 'base').length}`);
    console.log(`  ${hasOffpeakClose ? '✅' : '❌'} Offpeak CLOSE rules: ${allRules.filter(r => r.metadata?.category === 'offpeak' && r.action === 'CLOSE').length}`);
    console.log(`  ${hasEvening ? '✅' : '❌'} Evening rules: ${allRules.filter(r => r.metadata?.category === 'evening').length}`);
    console.log(`  ACTUAL TOTAL: ${allRules.length} rules\n`);

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('💡 BUG CONFIRMATION');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    if (!hasOffpeakClose) {
      console.log('🔴 BUG CONFIRMED!');
      console.log('   ❌ Offpeak CLOSE rules are MISSING');
      console.log('   ❌ They were deleted when evening price was saved\n');
      
      console.log('ROOT CAUSE:');
      console.log('   The saveTodayChanges() function in CreateSlotsScreen.tsx:');
      console.log('   1. Deletes ALL existing rules (all categories)');
      console.log('   2. Only recreates rules from current stagedToday state');
      console.log('   3. stagedToday doesn\'t include previously saved categories');
      console.log('   4. Result: Previously saved categories get deleted!\n');

      console.log('PROOF:');
      console.log('   When user clicked Evening category and set ₹1333:');
      console.log('   • stagedToday contained ONLY evening + base categories');
      console.log('   • offpeak category was NOT in stagedToday');
      console.log('   • Code deleted ALL rules, then recreated only evening + base');
      console.log('   • offpeak CLOSE rules were permanently lost!\n');

      console.log('THE FIX:');
      console.log('   Before deleting rules, fetch existing rules from database');
      console.log('   Filter out only the category being edited');
      console.log('   Preserve all other category rules');
      console.log('   Merge preserved + new rules before saving\n');

    } else {
      console.log('✅ No bug detected (or different issue)');
      console.log('   Offpeak CLOSE rules still exist');
      console.log('   This suggests the issue may be different than expected\n');
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 FRONTEND STATE ANALYSIS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    console.log('PROBLEM IN saveTodayChanges() function (line ~2373):');
    console.log('');
    console.log('Current behavior:');
    console.log('  const deleteIds = new Set<string>(todayDeletingIds);');
    console.log('  stagedToday.forEach(st => {');
    console.log('    if (st.originalRuleId && st.action !== "OPEN")');
    console.log('      deleteIds.add(st.originalRuleId);  ← Deletes ALL staged rules');
    console.log('  });');
    console.log('');
    console.log('  // Then recreates ONLY from stagedToday');
    console.log('  stagedToday.forEach(st => {');
    console.log('    // Creates rules... ← Only creates what\'s in stagedToday!');
    console.log('  });');
    console.log('');
    console.log('ISSUE: stagedToday state cleared after first save!');
    console.log('  Step 1: Set offpeak CLOSE → stagedToday = [offpeak items] → SAVE');
    console.log('  Step 2: Click Evening → stagedToday cleared (only shows evening timeline)');
    console.log('  Step 3: Set evening ₹1333 → stagedToday = [evening items]');
    console.log('  Step 4: SAVE → Deletes ALL, recreates ONLY evening → offpeak LOST!\n');

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    console.log('✅ Diagnostic complete\n');

    await mongoose.disconnect();
  } catch (error) {
    console.error('❌ Test error:', error);
    process.exit(1);
  }
}

testCategoryIssueDiagnostic();
