const mongoose = require('mongoose');
require('dotenv').config();

async function verifyCategories() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    
    const SlotRule = require('../models/SlotRule');
    const Slot = require('../models/Slot');
    
    console.log('\nÌæØ ========== CATEGORY TRACKING VERIFICATION ==========\n');
    
    // 1. Check SlotRules with categories
    console.log('Ì≥ã SlotRules with category metadata:');
    const rules = await SlotRule.find({ 
      'metadata.category': { $exists: true }
    }).select('action price metadata time_ranges').lean();
    
    console.log(`Found ${rules.length} rules with category metadata`);
    rules.forEach((r, i) => {
      console.log(`  Rule ${i+1}:`, {
        action: r.action,
        price: r.price,
        category: r.metadata?.category,
        sport: r.metadata?.sport,
        timeRanges: r.time_ranges?.length || 0
      });
    });
    
    // 2. Check Slots with categories
    console.log('\nÌ≥ä Slots with category metadata:');
    const categoryStats = await Slot.aggregate([
      { $match: { 'metadata.category': { $exists: true } } },
      { $group: { 
          _id: '$metadata.category',
          count: { $sum: 1 },
          avgPrice: { $avg: '$price' },
          statuses: { $addToSet: '$status' }
      } },
      { $sort: { _id: 1 } }
    ]);
    
    console.log('Category distribution:');
    categoryStats.forEach(cat => {
      console.log(`  ${cat._id}:`, {
        count: cat.count,
        avgPrice: cat.avgPrice,
        statuses: cat.statuses
      });
    });
    
    // 3. Check latest basketball slots
    console.log('\nÌøÄ Sample basketball slots with categories:');
    const basketballSlots = await Slot.find({ 
      'metadata.sport': 'basketball',
      'metadata.category': { $exists: true }
    })
    .select('date startTime price status metadata')
    .limit(5)
    .lean();
    
    basketballSlots.forEach((s, i) => {
      console.log(`  Slot ${i+1}:`, {
        date: s.date?.toISOString().split('T')[0],
        time: s.startTime?.toISOString().split('T')[1].substring(0, 5),
        price: s.price,
        status: s.status,
        category: s.metadata?.category
      });
    });
    
    // 4. Category coverage check
    console.log('\n‚úÖ Verification Summary:');
    const totalSlots = await Slot.countDocuments();
    const categorizedSlots = await Slot.countDocuments({ 'metadata.category': { $exists: true } });
    const totalRules = await SlotRule.countDocuments();
    const categorizedRules = await SlotRule.countDocuments({ 'metadata.category': { $exists: true } });
    
    console.log(`  Total Slots: ${totalSlots}`);
    console.log(`  Categorized Slots: ${categorizedSlots} (${((categorizedSlots/totalSlots)*100).toFixed(1)}%)`);
    console.log(`  Total Rules: ${totalRules}`);
    console.log(`  Categorized Rules: ${categorizedRules} (${((categorizedRules/totalRules)*100).toFixed(1)}%)`);
    
    if (categorizedSlots > 0 && categorizedRules > 0) {
      console.log('\nÌæâ SUCCESS: Category tracking is working!');
    } else {
      console.log('\n‚ö†Ô∏è WARNING: No categorized data found. Run a test workflow first.');
    }
    
    console.log('\n========================================\n');
    
    process.exit(0);
  } catch (e) {
    console.error('Error:', e);
    process.exit(1);
  }
}

verifyCategories();
