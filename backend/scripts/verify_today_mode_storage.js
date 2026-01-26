/**
 * Today Mode Database Storage Verification Script
 * 
 * This script queries MongoDB directly to show what's actually stored
 * when you create price/close rules in Today mode.
 * 
 * Usage:
 * 1. Create some price/close rules in Today mode frontend
 * 2. Run: node scripts/verify_today_mode_storage.js
 * 3. Compare output with what you created
 */

require('dotenv').config();
const mongoose = require('mongoose');

async function verifyTodayModeStorage() {
  try {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔍 TODAY MODE DATABASE STORAGE VERIFICATION');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to database:', process.env.MONGODB_URI);
    console.log('📦 Database name:', mongoose.connection.db.databaseName);
    console.log('');

    // Get today's date in ISO format (YYYY-MM-DD)
    const today = new Date();
    const todayISO = today.toISOString().slice(0, 10);
    console.log('📅 Today\'s date:', todayISO);
    console.log('📅 Day of week:', today.toLocaleDateString('en-US', { weekday: 'long' }));
    console.log('');

    // Load models first (required for populate to work)
    const Owner = require('../models/Owner');
    const TurfUnit = require('../models/TurfUnit');
    const Slot = require('../models/Slot');
    const SlotRule = require('../models/SlotRule');

    // Query slotrules collection directly (MongoDB native query)
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📋 QUERYING "slotrules" COLLECTION (Today Mode Rules)');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    // Find all rules that apply to today
    const todayDate = new Date(todayISO + 'T00:00:00.000Z');
    const todayRules = await SlotRule.find({
      date_start: { $lte: todayDate },
      date_end: { $gte: todayDate }
    })
    .populate('owner', 'ownerId phone')
    .populate('unit', 'name')
    .sort({ created_at: -1 });

    if (todayRules.length === 0) {
      console.log('⚠️  NO RULES FOUND for today\'s date');
      console.log('');
      console.log('💡 To test:');
      console.log('   1. Go to frontend Today mode');
      console.log('   2. Select some time slots (e.g., 10:00-12:00)');
      console.log('   3. Set a price (e.g., ₹500) or mark as closed');
      console.log('   4. Click "Save Changes"');
      console.log('   5. Run this script again');
      console.log('');
    } else {
      console.log(`✅ FOUND ${todayRules.length} RULES for today (${todayISO})\n`);

      // Group by action type
      const priceRules = todayRules.filter(r => r.action === 'PRICE');
      const closeRules = todayRules.filter(r => r.action === 'CLOSE');

      console.log(`   📊 Breakdown:`);
      console.log(`      • ${priceRules.length} PRICE rules`);
      console.log(`      • ${closeRules.length} CLOSE rules`);
      console.log('');

      // Display each rule in detail
      todayRules.forEach((rule, index) => {
        console.log(`━━━ Rule #${index + 1} ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
        console.log(`📍 Database Record ID: ${rule._id}`);
        console.log(`👤 Owner: ${rule.owner?.ownerId || rule.owner?.phone || rule.owner}`);
        console.log(`🎯 Action: ${rule.action}`);
        
        if (rule.action === 'PRICE') {
          console.log(`💰 Price: ₹${rule.price}`);
        }
        
        console.log(`📅 Date Range: ${rule.date_start.toISOString().slice(0, 10)} to ${rule.date_end.toISOString().slice(0, 10)}`);
        
        // Decode days_of_week bitmask
        const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const activeDays = days.filter((_, i) => (rule.days_of_week & (1 << i)) !== 0);
        console.log(`📆 Days of Week: ${activeDays.join(', ')} (bitmask: ${rule.days_of_week})`);
        
        // Time ranges
        if (rule.time_ranges && rule.time_ranges.length > 0) {
          console.log(`⏰ Time Ranges:`);
          rule.time_ranges.forEach(tr => {
            console.log(`   • ${tr.start} - ${tr.end}`);
          });
        } else {
          console.log(`⏰ Time Ranges: All day (00:00 - 24:00)`);
        }
        
        if (rule.unit) {
          console.log(`🏟️  Unit: ${rule.unit.name || rule.unit}`);
        }
        
        console.log(`📝 Status: ${rule.status}`);
        console.log(`🔒 Locked: ${rule.locked ? 'Yes' : 'No'}`);
        console.log(`⚙️  Priority: ${rule.priority}`);
        console.log(`📅 Created: ${rule.created_at.toLocaleString()}`);
        console.log(`📅 Updated: ${rule.updated_at.toLocaleString()}`);
        console.log('');
      });
    }

    // Query slots collection for today
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📋 QUERYING "slots" COLLECTION (Generated Slots)');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    const todaySlots = await Slot.find({
      date: todayDate
    })
    .populate('owner', 'ownerId phone')
    .populate('unit', 'name')
    .sort({ startTime: 1 })
    .limit(50); // Limit to first 50 slots to avoid overwhelming output

    const totalTodaySlots = await Slot.countDocuments({ date: todayDate });

    if (totalTodaySlots === 0) {
      console.log('⚠️  NO SLOTS FOUND for today\'s date');
      console.log('');
      console.log('💡 To generate slots:');
      console.log('   1. Go to frontend Today mode');
      console.log('   2. Set pricing (e.g., 30min: ₹500, 60min: ₹900, 120min: ₹1500)');
      console.log('   3. Click "Generate Slots" button');
      console.log('   4. Run this script again');
      console.log('');
    } else {
      console.log(`✅ FOUND ${totalTodaySlots} TOTAL SLOTS for today (${todayISO})`);
      console.log(`   Showing first 50 slots...\n`);

      // Group by status
      const statusCounts = {};
      const allSlots = await Slot.find({ date: todayDate });
      allSlots.forEach(s => {
        statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;
      });

      console.log(`   📊 Status Breakdown:`);
      Object.entries(statusCounts).forEach(([status, count]) => {
        console.log(`      • ${status}: ${count} slots`);
      });
      console.log('');

      // Show sample slots
      console.log(`   📋 Sample Slots (first 10):\n`);
      todaySlots.slice(0, 10).forEach((slot, index) => {
        const startTime = new Date(slot.startTime).toLocaleTimeString('en-US', { 
          hour: '2-digit', 
          minute: '2-digit',
          hour12: false 
        });
        const endTime = new Date(slot.endTime).toLocaleTimeString('en-US', { 
          hour: '2-digit', 
          minute: '2-digit',
          hour12: false 
        });
        
        console.log(`      ${index + 1}. ${startTime} - ${endTime} (${slot.durationMinutes}min) | ₹${slot.price} | ${slot.status} ${slot.unit ? `| ${slot.unit.name || slot.unit}` : ''}`);
      });
      console.log('');
    }

    // Summary statistics
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 DATABASE STORAGE SUMMARY');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    console.log(`   ✅ Today Mode Rules in DB: ${todayRules.length}`);
    console.log(`   ✅ Generated Slots in DB: ${totalTodaySlots}`);
    console.log(`   ✅ Database: ${mongoose.connection.db.databaseName}`);
    console.log(`   ✅ Collections used: slotrules, slots`);
    console.log('');

    if (todayRules.length > 0 || totalTodaySlots > 0) {
      console.log('🎉 VERIFICATION COMPLETE: Today mode IS storing data in real database!');
      console.log('');
      console.log('📝 What this proves:');
      console.log('   • Rules you created in Today mode are REAL MongoDB documents');
      console.log('   • Data persists across server restarts');
      console.log('   • "Reset Today" would DELETE these records from database');
      console.log('   • NOT "virtual data" - it\'s permanent database storage');
    }
    console.log('');

    await mongoose.connection.close();
    console.log('👋 Disconnected from database\n');

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run the verification
verifyTodayModeStorage();
