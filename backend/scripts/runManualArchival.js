require('dotenv').config();
const mongoose = require('mongoose');
const { runSlotArchival } = require('../jobs/slotArchival');

async function runManualArchival() {
  try {
    console.log('🔄 Connecting to MongoDB...\n');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🗂️  RUNNING MANUAL SLOT ARCHIVAL');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    const result = await runSlotArchival();

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 ARCHIVAL RESULTS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`  📦 History records created: ${result.archived}`);
    console.log(`  🗑️  Old slots deleted: ${result.deleted}`);
    console.log(`  📜 Old rules deleted: ${result.rulesDeleted || 0}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    if (result.deleted > 0) {
      console.log('✅ Archival completed successfully!\n');
    } else {
      console.log('✅ No old slots to archive - database is clean!\n');
    }

    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB\n');
  } catch (error) {
    console.error('❌ Error during manual archival:', error);
    process.exit(1);
  }
}

runManualArchival();
