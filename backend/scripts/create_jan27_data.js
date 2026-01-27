const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to DB');
    
    const Slot = require('../models/Slot');
    const SlotRule = require('../models/SlotRule');
    const Sport = require('../models/Sport');
    const TurfUnit = require('../models/TurfUnit');
    
    const ownerId = new mongoose.Types.ObjectId('693e8a995d676419198c3e3b');
    
    // Find or create sport
    let sport = await Sport.findOne({ name: /basketball/i });
    if (!sport) {
      sport = await Sport.create({ name: 'Basketball', category: 'outdoor' });
      console.log('Created Basketball sport');
    }
    console.log('Sport:', sport._id, sport.name);
    
    // Find turf unit
    let turfUnit = await TurfUnit.findOne({ owner: ownerId });
    if (!turfUnit) {
      // Create dummy turf unit
      const Turf = require('../models/Turf');
      let turf = await Turf.findOne({ owner: ownerId });
      if (!turf) {
        turf = await Turf.create({ owner: ownerId, name: 'Test Turf', location: 'Test' });
      }
      turfUnit = await TurfUnit.create({ 
        owner: ownerId, 
        turf: turf._id, 
        name: 'Court 1',
        sport: sport._id,
        kind: 'full',
        code: 'C1'
      });
      console.log('Created TurfUnit:', turfUnit._id);
    }
    console.log('TurfUnit:', turfUnit._id);
    
    // Delete old data
    await Slot.deleteMany({ owner: ownerId });
    await SlotRule.deleteMany({ owner: ownerId });
    console.log('🗑️  Deleted old slots and rules');
    
    // Create slots for TODAY (Jan 27, 2026)
    const today = new Date('2026-01-27T00:00:00Z');
    const slots = [];
    
    for (let hour = 6; hour < 23; hour++) {
      const start = new Date(today);
      start.setUTCHours(hour, 0, 0, 0);
      const end = new Date(start);
      end.setUTCHours(hour + 1, 0, 0, 0);
      
      slots.push({
        owner: ownerId,
        sport: sport._id,
        turfUnit: turfUnit._id,
        date: today,
        start_time: start,
        end_time: end,
        price: 500,
        status: 'available',
        mode: 'today'
      });
    }
    
    await Slot.insertMany(slots);
    console.log('✅ Created', slots.length, 'slots for Jan 27');
    
    // Create pricing rules with categories
    const rules = [
      { category: 'offpeak', price: 400, start: '01:00', end: '06:00' },
      { category: 'morning', price: 600, start: '06:00', end: '12:00' },
      { category: 'afternoon', price: 800, start: '12:00', end: '17:00' },
      { category: 'evening', price: 1000, start: '17:00', end: '23:00' }
    ];
    
    for (const rule of rules) {
      await SlotRule.create({
        owner: ownerId,
        action: 'PRICE',
        price: rule.price,
        date_start: today,
        date_end: new Date('2026-12-31T23:59:59Z'),
        time_ranges: [{ start: rule.start, end: rule.end }],
        metadata: { sport: 'basketball', category: rule.category }
      });
      console.log(`  ✓ ${rule.category}: ₹${rule.price} (${rule.start}-${rule.end})`);
    }
    
    // Verify
    const slotCount = await Slot.countDocuments({ owner: ownerId, date: today });
    const ruleCount = await SlotRule.countDocuments({ owner: ownerId, action: 'PRICE' });
    
    console.log('\n📊 Final counts:');
    console.log('  Slots:', slotCount);
    console.log('  Pricing Rules:', ruleCount);
    
    // Show sample rule
    const sampleRule = await SlotRule.findOne({ owner: ownerId, action: 'PRICE' });
    console.log('\n📋 Sample rule:');
    console.log('  Owner:', sampleRule.owner);
    console.log('  Action:', sampleRule.action);
    console.log('  Price:', sampleRule.price);
    console.log('  Date range:', sampleRule.date_start, 'to', sampleRule.date_end);
    console.log('  Sport:', sampleRule.metadata.sport);
    
    await mongoose.connection.close();
    console.log('\n✅ Done!');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
})();
