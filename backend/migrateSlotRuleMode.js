/**
 * Migration script: Add mode field to existing SlotRules
 * 
 * Logic:
 * - If date_start == date_end (same day) => mode: 'today'
 * - If date_start to date_end spans multiple days => mode: 'week'
 */
require('dotenv').config();
const mongoose = require('mongoose');

async function migrate() {
  await mongoose.connect(process.env.MONGODB_URI);
  const SlotRule = require('./models/SlotRule');
  
  console.log('\n🔄 MIGRATING SLOTRULES TO ADD MODE FIELD\n');
  
  // Get all rules without mode OR with 'custom' mode (incorrectly set by old backend default)
  const rulesWithoutMode = await SlotRule.find({ 
    $or: [
      { mode: { $exists: false } }, 
      { mode: null },
      { mode: 'custom' }  // Fix rules that were incorrectly defaulted to custom
    ] 
  });
  
  console.log(`Found ${rulesWithoutMode.length} rules without mode field`);
  
  let todayCount = 0;
  let weekCount = 0;
  
  for (const rule of rulesWithoutMode) {
    const start = new Date(rule.date_start);
    const end = new Date(rule.date_end);
    const daysDiff = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
    
    // Same day = today mode, multi-day = week mode
    const mode = daysDiff === 0 ? 'today' : 'week';
    
    await SlotRule.updateOne(
      { _id: rule._id },
      { $set: { mode: mode } }
    );
    
    if (mode === 'today') todayCount++;
    else weekCount++;
  }
  
  console.log('\n✅ MIGRATION COMPLETE');
  console.log(`   Updated ${todayCount} rules to mode: 'today'`);
  console.log(`   Updated ${weekCount} rules to mode: 'week'`);
  
  // Verify
  const todayRules = await SlotRule.countDocuments({ mode: 'today' });
  const weekRules = await SlotRule.countDocuments({ mode: 'week' });
  const customRules = await SlotRule.countDocuments({ mode: 'custom' });
  const noModeRules = await SlotRule.countDocuments({ 
    $or: [{ mode: { $exists: false } }, { mode: null }] 
  });
  
  console.log('\n📊 VERIFICATION:');
  console.log(`   Today rules: ${todayRules}`);
  console.log(`   Week rules: ${weekRules}`);
  console.log(`   Custom rules: ${customRules}`);
  console.log(`   Rules without mode: ${noModeRules}`);
  
  process.exit(0);
}

migrate().catch(e => {
  console.error('Migration failed:', e);
  process.exit(1);
});
