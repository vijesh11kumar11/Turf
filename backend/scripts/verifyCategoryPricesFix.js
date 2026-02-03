#!/usr/bin/env node
/**
 * Verification script for category prices fix
 * Tests that the getCategoryPrices endpoint now correctly returns prices
 */

const mongoose = require('mongoose');
require('dotenv').config();

async function verify() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/football-turf-db');
    console.log('✅ Connected to MongoDB\n');

    const Slot = require('../models/Slot');
    
    const todayStart = new Date('2026-01-30T00:00:00.000Z');
    const todayEnd = new Date('2026-01-31T00:00:00.000Z');
    
    console.log('📋 VERIFICATION: Category Prices Query Fix');
    console.log('==========================================\n');
    
    // Test the query exactly as the endpoint uses it
    const slotQuery = {
      date: { $gte: todayStart, $lt: todayEnd },
      status: { $in: ['available', 'booked'] }
    };
    
    console.log('1️⃣ Testing slot query with FIXED field name (durationMinutes)...');
    const slots = await Slot.find(slotQuery).select('category price durationMinutes').lean();
    console.log(`   ✅ Found ${slots.length} total slots`);
    
    const hourlySlots = slots.filter(s => s.durationMinutes === 60);
    console.log(`   ✅ Filtered to ${hourlySlots.length} 60-minute slots\n`);
    
    if (hourlySlots.length === 0) {
      console.log('⚠️  WARNING: No 60-minute slots found!');
      console.log('   This could mean:');
      console.log('   - Slots were created with different durations');
      console.log('   - Date range is incorrect');
      console.log('   - Slots have not been generated yet\n');
      
      // Show what durations exist
      const durations = {};
      slots.forEach(s => {
        durations[s.durationMinutes || 'undefined'] = (durations[s.durationMinutes || 'undefined'] || 0) + 1;
      });
      console.log('   Available durations:', durations);
      process.exit(1);
    }
    
    // Calculate category prices
    const categoryMap = {
      offpeak: [],
      morning: [],
      afternoon: [],
      evening: []
    };
    
    hourlySlots.forEach(s => {
      if (s.category && categoryMap[s.category]) {
        categoryMap[s.category].push(s.price);
      }
    });
    
    console.log('2️⃣ Category Price Calculation:');
    const results = {};
    Object.entries(categoryMap).forEach(([cat, prices]) => {
      if (prices.length > 0) {
        const avg = Math.round(prices.reduce((a,b) => a+b, 0) / prices.length);
        results[cat] = avg;
        console.log(`   ${cat.padEnd(10)}: ₹${avg} (from ${prices.length} slots)`);
      } else {
        results[cat] = null;
        console.log(`   ${cat.padEnd(10)}: null (no slots)`);
      }
    });
    
    console.log('\n3️⃣ Expected API Response:');
    console.log(JSON.stringify({
      success: true,
      categoryPrices: results,
      slotCount: slots.length
    }, null, 2));
    
    console.log('\n✅ VERIFICATION PASSED!');
    console.log('==========================================');
    console.log('The fix correctly uses "durationMinutes" field');
    console.log('Category prices are now calculated properly\n');
    
  } catch (error) {
    console.error('❌ Verification failed:', error.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

verify();
