/**
 * Debug Script: Check Basketball SlotRules After Offpeak Close
 * 
 * This script examines what rules were created and verifies they're correct.
 */

const mongoose = require('mongoose');
require('dotenv').config();

const SlotRule = require('../models/SlotRule');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/football-turf-db';

async function debugRules() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');
    
    const todayISO = new Date().toISOString().slice(0, 10);
    
    console.log('🔍 ========== BASKETBALL SLOT RULES ANALYSIS ==========\n');
    console.log(`📅 Date: ${todayISO}\n`);
    
    // Find all basketball rules for today
    const rules = await SlotRule.find({
      'metadata.sport': 'basketball',
      date_start: { $lte: new Date(todayISO) },
      date_end: { $gte: new Date(todayISO) }
    }).sort({ action: 1, unit: 1 });
    
    if (rules.length === 0) {
      console.log('❌ No basketball rules found for today.');
      console.log('💡 Please:');
      console.log('   1. Select Basketball in CreateSlots screen');
      console.log('   2. Click "Set Base" ₹45');
      console.log('   3. Click "Save & Apply Changes"');
      console.log('   4. Select offpeak 1-6 AM');
      console.log('   5. Click "Close"');
      console.log('   6. Click "Save & Apply Changes"');
      console.log('   7. Run this script again\n');
      return;
    }
    
    console.log(`📊 Total Rules Found: ${rules.length}\n`);
    
    // Organize by unit and action
    const byUnit = {};
    rules.forEach(r => {
      const unitId = r.unit ? r.unit.toString() : 'NO_UNIT';
      if (!byUnit[unitId]) byUnit[unitId] = { CLOSE: [], PRICE: [] };
      byUnit[unitId][r.action].push(r);
    });
    
    // Analyze each unit
    Object.keys(byUnit).forEach((unitId, idx) => {
      console.log(`\n${'='.repeat(70)}`);
      console.log(`UNIT ${idx + 1}: ${unitId}`);
      console.log('='.repeat(70));
      
      const unitRules = byUnit[unitId];
      
      // CLOSE rules
      console.log('\n📕 CLOSE RULES:');
      if (unitRules.CLOSE.length === 0) {
        console.log('   ✅ No CLOSE rules (all hours should be available)');
      } else {
        unitRules.CLOSE.forEach((rule, i) => {
          console.log(`\n   CLOSE Rule #${i + 1}:`);
          console.log(`   Category: ${rule.metadata?.category || 'none'}`);
          console.log(`   Time Ranges (UTC from DB):`);
          rule.time_ranges.forEach(tr => {
            console.log(`     - ${tr.start} to ${tr.end}`);
            
            // Convert to IST for verification
            const [sh, sm] = tr.start.split(':').map(Number);
            const [eh, em] = tr.end.split(':').map(Number);
            
            const startUtcMin = sh * 60 + sm;
            const endUtcMin = eh * 60 + em;
            
            const offset = -330; // IST is UTC+5:30, getTimezoneOffset() returns -330
            const startIstMin = ((startUtcMin - offset) % 1440 + 1440) % 1440;
            const endIstMin = ((endUtcMin - offset) % 1440 + 1440) % 1440;
            
            const startIstH = Math.floor(startIstMin / 60);
            const startIstM = startIstMin % 60;
            const endIstH = Math.floor(endIstMin / 60);
            const endIstM = endIstMin % 60;
            
            console.log(`       → IST ${String(startIstH).padStart(2, '0')}:${String(startIstM).padStart(2, '0')} to ${String(endIstH).padStart(2, '0')}:${String(endIstM).padStart(2, '0')}`);
          });
          
          // Expected for offpeak 1-6 AM: UTC 19:30-00:30
          if (rule.metadata?.category === 'offpeak') {
            const hasCorrectRange = rule.time_ranges.some(tr => 
              tr.start === '19:30' && (tr.end === '00:30' || tr.end === '24:30')
            );
            if (hasCorrectRange) {
              console.log('   ✅ CORRECT: Offpeak range covers IST 1:00-6:00 AM');
            } else {
              console.log('   ❌ WRONG: Offpeak range does NOT match IST 1:00-6:00 AM');
            }
          }
        });
      }
      
      // PRICE rules
      console.log('\n\n📗 PRICE RULES:');
      if (unitRules.PRICE.length === 0) {
        console.log('   ❌ No PRICE rules (slots won\'t show prices)');
      } else {
        unitRules.PRICE.forEach((rule, i) => {
          console.log(`\n   PRICE Rule #${i + 1}:`);
          console.log(`   Price: ₹${rule.price}`);
          console.log(`   Category: ${rule.metadata?.category || 'none'}`);
          console.log(`   Time Ranges (UTC from DB):`);
          rule.time_ranges.forEach(tr => {
            console.log(`     - ${tr.start} to ${tr.end}`);
            
            // Convert to IST
            const [sh, sm] = tr.start.split(':').map(Number);
            const [eh, em] = tr.end.split(':').map(Number);
            
            const startUtcMin = sh * 60 + sm;
            const endUtcMin = eh * 60 + em;
            
            const offset = -330;
            const startIstMin = ((startUtcMin - offset) % 1440 + 1440) % 1440;
            const endIstMin = ((endUtcMin - offset) % 1440 + 1440) % 1440;
            
            const startIstH = Math.floor(startIstMin / 60);
            const startIstM = startIstMin % 60;
            const endIstH = Math.floor(endIstMin / 60);
            const endIstM = endIstMin % 60;
            
            console.log(`       → IST ${String(startIstH).padStart(2, '0')}:${String(startIstM).padStart(2, '0')} to ${String(endIstH).padStart(2, '0')}:${String(endIstM).padStart(2, '0')}`);
          });
          
          // Check for malformed ranges
          const hasMalformed = rule.time_ranges.some(tr => {
            const [sh, sm] = tr.start.split(':').map(Number);
            const [eh, em] = tr.end.split(':').map(Number);
            const startMin = sh * 60 + sm;
            const endMin = eh * 60 + em;
            return endMin < startMin && !(startMin > 1380 && endMin < 60);
          });
          
          if (hasMalformed) {
            console.log('   ❌ MALFORMED: Range has end < start without valid day wrap');
          }
          
          // Expected after offpeak close: should avoid 1-6 AM IST
          if (rule.metadata?.category === 'base') {
            console.log('   ℹ️  Base price - should cover all non-closed hours');
          }
        });
      }
    });
    
    // Summary
    console.log('\n\n📊 ========== SUMMARY ==========');
    console.log(`Total Units: ${Object.keys(byUnit).length}`);
    console.log(`Total Rules: ${rules.length}`);
    console.log(`  CLOSE rules: ${rules.filter(r => r.action === 'CLOSE').length}`);
    console.log(`  PRICE rules: ${rules.filter(r => r.action === 'PRICE').length}`);
    
    const offpeakRules = rules.filter(r => r.metadata?.category === 'offpeak');
    if (offpeakRules.length > 0) {
      console.log(`\n✅ Offpeak CLOSE rules found: ${offpeakRules.length}`);
      console.log('   Expected: 2 (one per court)');
    } else {
      console.log('\n⚠️  No offpeak CLOSE rules found');
    }
    
    console.log('\n' + '='.repeat(70) + '\n');
    
    await mongoose.disconnect();
  } catch (error) {
    console.error('❌ Error:', error);
    await mongoose.disconnect();
  }
}

debugRules();
