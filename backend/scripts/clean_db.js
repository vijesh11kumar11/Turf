/**
 * CLEAN DATABASE - Delete all slots and rules
 * Run this to start fresh testing
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const Owner = require('../models/Owner');

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  const owner = await Owner.findOne({ ownerId: 'owner-1769513056938-kfgimqe1h' });
  if (!owner) {
    console.error('❌ Owner not found');
    process.exit(1);
  }

  console.log('═══════════════════════════════════════════════════════');
  console.log('🗑️  DATABASE CLEANUP');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`👤 Owner: ${owner.username} (${owner.ownerId})\n`);

  // Delete all slots
  const slotsResult = await Slot.deleteMany({ owner: owner._id });
  console.log(`✅ Deleted ${slotsResult.deletedCount} slots`);

  // Delete all slot rules
  const rulesResult = await SlotRule.deleteMany({ owner: owner._id });
  console.log(`✅ Deleted ${rulesResult.deletedCount} slot rules`);

  console.log('\n═══════════════════════════════════════════════════════');
  console.log('✅ DATABASE CLEANED - Ready for fresh testing!');
  console.log('═══════════════════════════════════════════════════════\n');

  await mongoose.connection.close();
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});
