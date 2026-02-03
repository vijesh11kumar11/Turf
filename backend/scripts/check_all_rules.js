const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const TurfUnit = require('../models/TurfUnit');

async function checkAllRules() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('\n✅ Connected to MongoDB\n');

    // Get ALL SlotRules
    const allRules = await SlotRule.find({})
      .populate('unit', 'name sport')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    console.log(`📊 Total SlotRules in database: ${allRules.length}\n`);

    if (allRules.length === 0) {
      console.log('❌ No rules found in database!');
      await mongoose.disconnect();
      process.exit(0);
    }

    // Group by date
    const byDate = {};
    allRules.forEach(rule => {
      const dateKey = rule.date ? rule.date.toISOString().split('T')[0] : 'NO-DATE';
      if (!byDate[dateKey]) byDate[dateKey] = [];
      byDate[dateKey].push(rule);
    });

    console.log('📅 Rules by date:\n');
    Object.keys(byDate).sort().reverse().forEach(dateKey => {
      const rules = byDate[dateKey];
      console.log(`\n🗓️  ${dateKey} (${rules.length} rules)`);
      console.log('─'.repeat(70));
      
      rules.forEach((rule, idx) => {
        const unitInfo = rule.unit ? `${rule.unit.name} (${rule.unit.sport})` : 'NO UNIT';
        console.log(`\n  ${idx + 1}. ${rule.action} - ${unitInfo}`);
        console.log(`     Rule ID: ${rule._id}`);
        console.log(`     Category: ${rule.category || 'none'}`);
        console.log(`     Price: ${rule.price !== undefined ? '₹' + rule.price : 'N/A'}`);
        console.log(`     Time ranges: ${rule.time_ranges.length}`);
        
        rule.time_ranges.forEach((range, ridx) => {
          const offset = new Date().getTimezoneOffset(); // -330 for IST
          
          // Convert UTC to local IST
          const startUtcMin = range.start_hour * 60 + range.start_minute;
          const endUtcMin = range.end_hour * 60 + range.end_minute;
          
          const startLocalMin = startUtcMin - offset;
          const endLocalMin = endUtcMin - offset;
          
          const startNorm = ((startLocalMin % 1440) + 1440) % 1440;
          const endNorm = ((endLocalMin % 1440) + 1440) % 1440;
          
          const startH = Math.floor(startNorm / 60);
          const startM = startNorm % 60;
          const endH = Math.floor(endNorm / 60);
          const endM = endNorm % 60;
          
          const utcTime = `${String(range.start_hour).padStart(2, '0')}:${String(range.start_minute).padStart(2, '0')}-${String(range.end_hour).padStart(2, '0')}:${String(range.end_minute).padStart(2, '0')}`;
          const istTime = `${String(startH).padStart(2, '0')}:${String(startM).padStart(2, '0')}-${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
          
          console.log(`       ${ridx + 1}. UTC ${utcTime} → IST ${istTime}`);
        });
      });
    });

    console.log('\n\n🔍 BASKETBALL RULES SPECIFICALLY:\n');
    const basketballRules = allRules.filter(r => r.unit && r.unit.sport === 'Basketball');
    
    if (basketballRules.length === 0) {
      console.log('❌ No basketball rules found!');
    } else {
      console.log(`✅ Found ${basketballRules.length} basketball rules\n`);
      
      basketballRules.forEach((rule, idx) => {
        console.log(`${idx + 1}. ${rule.action} - ${rule.unit.name}`);
        console.log(`   Date: ${rule.date ? rule.date.toISOString().split('T')[0] : 'NO DATE'}`);
        console.log(`   Category: ${rule.category || 'none'}`);
        console.log(`   Time ranges: ${rule.time_ranges.map(r => 
          `${String(r.start_hour).padStart(2, '0')}:${String(r.start_minute).padStart(2, '0')}-${String(r.end_hour).padStart(2, '0')}:${String(r.end_minute).padStart(2, '0')}`
        ).join(', ')}`);
      });
    }

    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB\n');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

checkAllRules();
