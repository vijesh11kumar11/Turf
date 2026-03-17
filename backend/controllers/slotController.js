const Slot = require('../models/Slot');
const Owner = require('../models/Owner');
const User = require('../models/User');
const CategoryPricing = require('../models/CategoryPricing');
const mongoose = require('mongoose');

// Rule-based management additions
const SlotRule = require('../models/SlotRule');
const TodaySlotHistory = require('../models/TodaySlotHistory');

// Helper to floor date to midnight UTC (important for cross-timezone consistency)
function startOfDay(d){ 
  const dt = new Date(d); 
  dt.setUTCHours(0,0,0,0); 
  return dt; 
}

// Import helper (non-destructive refactor)
const { performSlotGeneration } = require('./slotGenerationHelper');

// Generate slots (wrapper around performSlotGeneration helper)
exports.generateSlots = async (req,res) => {
  try {
    console.log('\n⚡ ========== GENERATE SLOTS STARTED ==========');
    
    const body = req.body || {};
    const {
      mode,
      startDate,
      endDate,
      durations = [30,60,120],
      singleDayPricing,
      patternPricing,
      eveningCutoff = '18:00',
      closeHours = [],
      manageRanges = [],
      unitIds
    } = body;

    console.log('📥 Request payload:', {
      mode,
      startDate,
      endDate,
      durations,
      unitIdsCount: unitIds?.length,
      hasSingleDayPricing: !!singleDayPricing,
      hasPatternPricing: !!patternPricing
    });

    if(!['today','tomorrow','week','custom'].includes(mode)) {
      return res.status(400).json({ error:'Invalid mode'});
    }

    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Only owners can generate slots' });
    const owner = await Owner.findOne({ ownerId: ownerJwt?.ownerId });
    if(!owner) return res.status(403).json({ error:'Owner not found' });

    // Resolve date range
    let from = startDate ? new Date(startDate) : new Date();
    if(mode==='tomorrow') { from = new Date(); from.setDate(from.getDate()+1); }
    if(mode==='today') from = new Date();
    if(startDate && isNaN(from.getTime())) return res.status(400).json({ error:'Invalid startDate'});
    let to;
    switch(mode){
      case 'today': to = new Date(from); break;
      case 'tomorrow': to = new Date(from); break;
      case 'week': {
        if(!startDate) return res.status(400).json({ error:'startDate required for week mode'});
        to = new Date(from); to.setDate(to.getDate()+6); break;
      }
      case 'custom': {
        if(!startDate) return res.status(400).json({ error:'startDate required for custom mode'});
        if(!endDate) return res.status(400).json({ error:'endDate required for custom mode'});
        to = new Date(endDate);
        if(isNaN(to.getTime())) return res.status(400).json({ error:'Invalid endDate'});
        break;
      }
    }
    from = startOfDay(from); to = startOfDay(to);

    // Validate pricing presence
    if(['today','tomorrow'].includes(mode)) {
      if(!singleDayPricing) return res.status(400).json({ error:'singleDayPricing required for this mode'});
    } else {
      const hasManagePrices = Array.isArray(manageRanges) && manageRanges.some(r => r?.prices && Object.keys(r.prices).length);
      if(!patternPricing && !hasManagePrices) return res.status(400).json({ error:'Provide patternPricing or manageRanges with prices' });
    }

    // Normalize management ranges
    const normManage = Array.isArray(manageRanges) ? manageRanges.map(r => ({
      fromDay: typeof r.fromDayIndex === 'number'? r.fromDayIndex : (typeof r.fromDay === 'number'? r.fromDay: null),
      toDay: typeof r.toDayIndex === 'number'? r.toDayIndex : (typeof r.toDay === 'number'? r.toDay: null),
      fromHour: typeof r.fromHour === 'number'? r.fromHour: 0,
      toHour: typeof r.toHour === 'number'? r.toHour: 24,
      prices: r.prices || r.pricing || {},
      close: !!r.close,
      tag: r.tag || r.label || null
    })).filter(r=> r.fromDay!=null && r.toDay!=null) : [];

    // Unit selection (optional)
    let targetUnits = [null];
    let unitDetails = []; // Store full unit details for sportType determination
    if(Array.isArray(unitIds) && unitIds.length){
      const TurfUnit = require('../models/TurfUnit');
      const units = await TurfUnit.find({ _id: { $in: unitIds }, turf: owner.turf }).populate('sportId');
      if(units.length===0) return res.status(400).json({ error:'No valid units found for this owner/turf' });
      targetUnits = units.map(u=> u._id);
      unitDetails = units;
    }

    const eveningHour = parseInt(eveningCutoff.split(':')[0]||'18',10);

    // Auto-archive old slots before generating new ones (non-blocking)
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const oldSlotCount = await Slot.countDocuments({
        owner: owner._id,
        date: { $lt: today },
        status: { $in: ['available', 'closed'] }
      });

      if (oldSlotCount > 0) {
        console.log('🗂️ Found', oldSlotCount, 'old slots to archive');
        
        // Archive in background (don't wait for it to complete)
        setImmediate(async () => {
          try {
            const oldSlots = await Slot.find({
              owner: owner._id,
              date: { $lt: today },
              status: { $in: ['available', 'closed'] }
            }).lean();

            // Group by date and sport
            const historyMap = new Map();
            oldSlots.forEach(slot => {
              const dateKey = slot.date.toISOString().split('T')[0];
              const sport = slot.metadata?.sport || 'unknown';
              const key = `${dateKey}-${sport}`;

              if (!historyMap.has(key)) {
                historyMap.set(key, {
                  owner: owner._id,
                  turf: owner.turf,
                  date: slot.date,
                  sportType: sport,
                  rules: [],
                  slotCount: 0
                });
              }
              historyMap.get(key).slotCount++;
            });

            // Create history records
            const historyDocs = Array.from(historyMap.values());
            await TodaySlotHistory.insertMany(historyDocs);

            // Delete archived slots
            const slotIds = oldSlots.map(s => s._id);
            await Slot.deleteMany({ _id: { $in: slotIds } });

            console.log('✅ Auto-archived', oldSlotCount, 'old slots');
          } catch (archiveErr) {
            console.error('⚠️ Auto-archive error (non-critical):', archiveErr.message);
          }
        });
      }
    } catch (archiveCheckErr) {
      console.error('⚠️ Archive check error (non-critical):', archiveCheckErr.message);
    }

    // LOG: Exact date range being generated
    console.log('\n📅 EXACT DATE RANGE TO GENERATE:');
    console.log('  FROM:', from.toISOString(), '(', from.toISOString().split('T')[0], ')');
    console.log('  TO:', to.toISOString(), '(', to.toISOString().split('T')[0], ')');
    console.log('  Mode:', mode);
    console.log('  Units:', targetUnits.length);
    console.log('  Durations:', durations);
    
    // LOG: Check existing slots before generation
    const existingSlots = await Slot.find({ owner: owner._id }).sort({ startTime: 1 }).lean();
    console.log('\n📊 EXISTING SLOTS IN DATABASE BEFORE GENERATION:');
    console.log('  Total count:', existingSlots.length);
    if (existingSlots.length > 0) {
      const firstSlot = existingSlots[0];
      const lastSlot = existingSlots[existingSlots.length - 1];
      console.log('  First slot:', {
        date: firstSlot.date?.toISOString().split('T')[0],
        startTime: firstSlot.startTime?.toISOString(),
        price: firstSlot.price,
        status: firstSlot.status
      });
      console.log('  Last slot:', {
        date: lastSlot.date?.toISOString().split('T')[0],
        startTime: lastSlot.startTime?.toISOString(),
        price: lastSlot.price,
        status: lastSlot.status
      });
      
      // Check date distribution
      const dateGroups = {};
      existingSlots.forEach(s => {
        const dateKey = s.date?.toISOString().split('T')[0];
        dateGroups[dateKey] = (dateGroups[dateKey] || 0) + 1;
      });
      console.log('  Slots per date:', dateGroups);
      
      // Check time range for today's slots
      const todaySlots = existingSlots.filter(s => {
        const slotDate = s.date?.toISOString().split('T')[0];
        const fromDate = from.toISOString().split('T')[0];
        return slotDate === fromDate;
      });
      if (todaySlots.length > 0) {
        const times = todaySlots.map(s => {
          const st = new Date(s.startTime);
          return st.getUTCHours() + ':' + String(st.getUTCMinutes()).padStart(2, '0');
        }).sort();
        console.log('  Existing slots for target date (' + from.toISOString().split('T')[0] + '):', todaySlots.length);
        console.log('  Time range:', times[0], 'to', times[times.length - 1]);
      }
    }

    const stats = await performSlotGeneration({
      owner,
      targetUnits,
      unitDetails,
      from,
      to,
      durations,
      singleDayPricing,
      patternPricing,
      eveningHour,
      closeHours,
      normManage
    });

    if(process.env.NODE_ENV !== 'test'){
      console.log('\n📊 Slot generation summary:', {
        constructed: stats.constructed,
        insertedCount: stats.insertedCount,
        dupCount: stats.dupCount,
        skippedNoPrice: stats.skippedNoPrice,
        otherErrors: stats.otherErrors
      });
      console.log('📅 Date range:', from.toISOString(), 'to', to.toISOString());
      console.log('📊 Owner total slots after:', await Slot.countDocuments({ owner: owner._id }));
      
      // CRITICAL DIAGNOSTIC: Check if generation actually succeeded
      if (stats.insertedCount === 0 && stats.constructed > 0) {
        console.error('\n🚨 ========== CRITICAL ERROR DETECTED ==========');
        console.error('❌ ZERO SLOTS INSERTED BUT', stats.constructed, 'WERE CONSTRUCTED!');
        console.error('📋 This means ALL slots failed to insert!');
        console.error('🔍 Failure breakdown:');
        console.error('  - Duplicate key errors:', stats.dupCount);
        console.error('  - Other errors:', stats.otherErrors);
        console.error('  - Skipped (no price):', stats.skippedNoPrice);
        console.error('\n💡 PROBABLE CAUSE:');
        console.error('  Old slots from previous generation still exist in database.');
        console.error('  These are blocking new slot creation due to unique index.');
        console.error('\n🔧 RECOMMENDED FIX:');
        console.error('  1. Delete old slots for this date range');
        console.error('  2. Re-run Generate Slots');
        console.error('\n🔍 Use this query to find conflicting slots:');
        console.error('  Slot.find({ owner: "' + owner._id + '", date: { $gte: "' + from.toISOString() + '", $lte: "' + to.toISOString() + '" } })');
        console.error('========== END CRITICAL ERROR ==========\n');
      }
      
      console.log('🏁 ========== GENERATE SLOTS COMPLETE ==========\n');
    }
    const hardCap = parseInt(process.env.SLOT_GENERATION_HARD_CAP||'10000',10);
    
    // Return failure status if no slots were inserted
    const isSuccess = stats.insertedCount > 0 || (stats.constructed === 0 && stats.skippedNoPrice > 0);
    
    res.json({
      success: isSuccess,
      created: stats.insertedCount,
      duplicates: stats.dupCount,
      skippedNoPrice: stats.skippedNoPrice,
      otherErrors: stats.otherErrors,
      range:{ from: from.toISOString().slice(0,10), to: to.toISOString().slice(0,10) },
      units: targetUnits.length,
      capped: stats.constructed > hardCap,
      error: stats.insertedCount === 0 && stats.constructed > 0 
        ? `Failed to insert ${stats.constructed} slots. Found ${stats.dupCount} duplicates. Delete old slots and try again.`
        : undefined
    });
  } catch(err){
    console.error('generateSlots error', err);
    res.status(500).json({ error:'Internal server error'});
  }
};

// Public: get distinct sport types the owner has slots for
exports.listPublicSports = async (req, res) => {
  try {
    const { ownerId } = req.query;
    if (!ownerId) return res.status(400).json({ error: 'ownerId required' });
    const ownerDoc = mongoose.Types.ObjectId.isValid(ownerId)
      ? await Owner.findById(ownerId)
      : await Owner.findOne({ ownerId });
    if (!ownerDoc) return res.status(404).json({ error: 'Owner not found' });
    const sports = await Slot.distinct('sportType', {
      owner: ownerDoc._id,
      status: { $in: ['available', 'reserved', 'booked'] },
      date: { $gte: startOfDay(new Date()) },
    });
    res.json({ success: true, sports: sports.filter(Boolean) });
  } catch (err) {
    console.error('listPublicSports error', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Public list slots for a turf/date range
exports.listPublicSlots = async (req,res) => {
  try {
    const { turfId, ownerId, from, to, date, sportType } = req.query;
    const ownerView = false; // future flag
  let q = { status: { $in:['available','reserved','booked'] } };
    if(turfId) q.turf = turfId;
    if(ownerId) {
      const ownerDoc = mongoose.Types.ObjectId.isValid(ownerId)
        ? await Owner.findById(ownerId)
        : await Owner.findOne({ ownerId });
      if(ownerDoc) q.owner = ownerDoc._id;
    }
    if(sportType) q.sportType = sportType;
    let fromDate, toDate;
    if(date){
      fromDate = startOfDay(new Date(date));
      toDate = new Date(fromDate); toDate.setDate(toDate.getDate()+1);
    } else {
      fromDate = from? startOfDay(new Date(from)): startOfDay(new Date());
      toDate = to? startOfDay(new Date(to)) : new Date(fromDate); toDate.setDate(toDate.getDate()+7);
    }
    q.date = { $gte: fromDate, $lt: toDate };
    const slots = await Slot.find(q).sort({ startTime:1 });
    res.json({ success:true, slots });
  } catch(err){
    console.error('listPublicSlots error', err);
    res.status(500).json({ error:'Internal server error'});
  }
};

// Reserve slot (user) - user holds slot pending payment
exports.reserveSlot = async (req,res) => {
  try {
    const slotId = req.params.id;
    const userId = req.userId;
    if(!userId) return res.status(403).json({ error:'Only users can reserve slots' });
    const user = await User.findOne({ userId });
    if(!user) return res.status(404).json({ error:'User not found' });
    // Pre-read just duration & status to avoid temporary reservation for disallowed 30m slots
    const pre = await Slot.findById(slotId).select('durationMinutes status');
    if(!pre || pre.status !== 'available') return res.status(409).json({ error:'Slot no longer available' });
    if(pre.durationMinutes === 30){
      return res.status(400).json({ error:'30 minute bookings are not allowed. Please choose longer duration.' });
    }
    const slot = await Slot.findOneAndUpdate(
      { _id:slotId, status:'available' },
      { $set:{ status:'reserved', reservedByUser: user._id } },
      { new:true }
    ).populate('owner','ownerId').populate('reservedByUser','userId username');
    if(!slot) return res.status(409).json({ error:'Slot no longer available' });
    res.json({ success:true, slot });
  } catch(err){
    console.error('reserveSlot error', err);
    res.status(500).json({ error:'Internal server error'});
  }
};

// Close/open slot (owner)
exports.setSlotStatus = async (req,res) => {
  try {
    const { id } = req.params; const { action } = req.body; // action: close|open
  const slot = await Slot.findById(id).populate('owner');
    if(!slot) return res.status(404).json({ error:'Not found' });
  const ownerJwt = req.user;
  if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required' });
  const owner = await Owner.findOne({ ownerId: ownerJwt.ownerId });
  if(!owner || slot.owner.toString() !== owner._id.toString()) return res.status(403).json({ error:'Not authorized for this slot' });
  if(['booked','reserved'].includes(slot.status) && action==='close') return res.status(400).json({ error:'Cannot close booked/reserved slot' });
    if(action==='close') slot.status='closed';
    else if(action==='open' && slot.status==='closed') slot.status='available';
    await slot.save();
    res.json({ success:true, slot });
  } catch(err){
    console.error('setSlotStatus error', err);
    res.status(500).json({ error:'Internal server error'});
  }
};

// Fake payment endpoint finalizes reservation into booked
exports.payForSlot = async (req,res) => {
  try {
    const { slotId } = req.body;
    const userId = req.userId;
    if(!userId) return res.status(403).json({ error:'Only users can pay' });
    const user = await User.findOne({ userId });
    if(!user) return res.status(404).json({ error:'User not found' });
    const slot = await Slot.findOneAndUpdate(
      { _id: slotId, status:'reserved', reservedByUser: user._id },
      { $set:{ status:'booked', bookedByUser: user._id, paidAt: new Date() } },
      { new:true }
    ).populate('bookedByUser','userId username');
    if(!slot) return res.status(400).json({ error:'Slot not in reserved state for this user' });
    res.json({ success:true, message:'Payment successful', slot });
  } catch(err){
    console.error('payForSlot error', err);
    res.status(500).json({ error:'Internal server error'});
  }
};

// Owner private listing (includes closed) with optional date or range & status filter
exports.listOwnerSlots = async (req,res) => {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required' });
    const owner = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if(!owner) return res.status(403).json({ error:'Owner not found' });

    const { from, to, date, status } = req.query;
    let fromDate, toDate;
    if(date){
      fromDate = startOfDay(new Date(date));
      toDate = new Date(fromDate); toDate.setDate(toDate.getDate()+1);
    } else {
      fromDate = from? startOfDay(new Date(from)) : startOfDay(new Date());
      const toDateRaw = to? new Date(to) : null;
      // Validate toDate - if invalid, default to 7 days from fromDate
      if (toDateRaw && !isNaN(toDateRaw.getTime())) {
        toDate = startOfDay(toDateRaw);
        toDate.setDate(toDate.getDate() + 1); // Increment to next day for proper range
      } else {
        toDate = new Date(fromDate);
        toDate.setDate(toDate.getDate()+7);
      }
    }
  // Query by 'date' field (IST date) instead of 'startTime' (UTC) to get all slots for the IST day
  // This ensures we don't miss early morning IST slots that have UTC startTime on previous day
  const q = { owner: owner._id, date: { $gte: fromDate, $lt: toDate } };
  console.log('Owner list slots query (by date field)', { fromDate, toDate, statusFilter: status, owner: owner._id });
    if(status){
      const statuses = String(status).split(',');
      q.status = { $in: statuses };
    }
    let slots = await Slot.find(q)
      .populate('reservedByUser','userId username')
      .populate('bookedByUser','userId username')
      .sort({ startTime:1 });
  console.log('Owner list slots result count', slots.length, 'queryWindow', { fromDate, toDate });

    // Append computed discount percent for convenience
    slots = slots.map(s => {
      let discountPercent = null;
      if(s.baseComparisonPrice && s.price && s.baseComparisonPrice > s.price){
        discountPercent = Math.round(((s.baseComparisonPrice - s.price)/s.baseComparisonPrice)*100);
      }
      return { ...s.toObject(), discountPercent };
    });

    res.json({ success:true, slots });
  } catch(err){
    console.error('listOwnerSlots error', err);
    res.status(500).json({ error:'Internal server error' });
  }
};

// Delete all slots for owner (excluding booked/reserved unless force=1 provided)
exports.deleteOwnerSlots = async (req,res) => {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required' });
    const owner = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if(!owner) return res.status(403).json({ error:'Owner not found' });
    const force = req.query.force === '1';
  // Build query using stored owner._id; fallback attempt if no matches will be logged
  const q = { owner: owner._id };
    if(!force){
      q.status = { $in:['available','closed'] };
    }
    let preCount = await Slot.countDocuments(q);
    if(preCount === 0){
      // Debug: list one sample slot to inspect owner reference mismatch
      const sample = await Slot.findOne();
      console.log('deleteOwnerSlots debug sampleOwner', sample?.owner, 'expected', owner._id);
    }
  const result = await Slot.deleteMany(q);
  console.log('deleteOwnerSlots', { force, query:q, preCount, deleted: result.deletedCount });
  res.json({ success:true, deleted: result.deletedCount, preCount, force });
  } catch(err){
    console.error('deleteOwnerSlots error', err);
    res.status(500).json({ error:'Internal server error' });
  }
};

// Helper to compute day-of-week bitmask from array [1..7] Mon..Sun
function dowMask(days){
  if(!Array.isArray(days) || days.length===0) return 0;
  return days.reduce((m,d)=> m | (1 << (d-1)), 0);
}

exports.createRules = async (req,res)=> {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required'});
    const ownerModel = await require('../models/Owner').findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error:'Owner model not found'});

    const { rules } = req.body; // rules: [{ action, price, date_start, date_end, days_of_week, time_ranges, exclusions, priority }]
    if(!Array.isArray(rules) || rules.length===0) return res.status(400).json({ error:'rules array required'});

    const docs = [];
    for(const r of rules){
      const doc = new SlotRule({
        owner: ownerModel._id,
        turf: ownerModel.turf||null,
        unit: r.unit || null, // Include unit for sport-isolated rules
        sport: r.metadata?.sport || r.sport || null, // Store sport for filtering
        mode: r.mode || 'custom', // Store mode (today/week/custom)
        date: r.date_start ? new Date(r.date_start) : null, // Store single date for today mode
        category: r.metadata?.category || null, // Store category for filtering
        metadata: r.metadata || {}, // Store sport info
        action: r.action,
        price: r.price,
        date_start: new Date(r.date_start),
        date_end: new Date(r.date_end),
        days_of_week: typeof r.days_of_week === 'number'? r.days_of_week : dowMask(r.days_of_week||[]),
        time_ranges: Array.isArray(r.time_ranges)? r.time_ranges: [],
        exclusions: (r.exclusions||[]).map(d=> new Date(d)),
        priority: r.priority ?? 10,
        status: r.status || 'ACTIVE',
        created_by: ownerModel._id
      });
      await doc.validate();
      docs.push(doc);
    }
    
    // NOTE: Do NOT bulk-delete existing rules by date range here.
    // The frontend (saveWeekChanges / saveTodayChanges) explicitly deletes only the specific
    // rule IDs that need to be removed (via deleteIds) BEFORE calling createRules.
    // A bulk delete by unit+date range would destroy rules (e.g., a CLOSE rule for morning)
    // that were intentionally preserved from a prior save when only a subset is being updated.
    
    await SlotRule.insertMany(docs);
    res.json({ success:true, created: docs.length });
  } catch(e){ console.error('createRules', e); res.status(500).json({ error: e.message }); }
};

exports.listRules = async (req,res)=> {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required'});
    const ownerModel = await require('../models/Owner').findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error:'Owner model not found'});
    const docs = await SlotRule.find({ owner: ownerModel._id }).sort({ priority:-1, updated_at:-1 });
    res.json({ success:true, rules: docs });
  } catch(e){ console.error('listRules', e); res.status(500).json({ error: e.message }); }
};

exports.deleteRule = async (req,res)=> {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required'});
    const ownerModel = await require('../models/Owner').findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error:'Owner model not found'});
    const { id } = req.params;
    const doc = await SlotRule.findOne({ _id:id, owner: ownerModel._id });
    if(!doc) return res.status(404).json({ error:'Rule not found'});
    if(doc.locked) return res.status(400).json({ error:'Rule locked'});
    await doc.deleteOne();
    res.json({ success:true });
  } catch(e){ console.error('deleteRule', e); res.status(500).json({ error: e.message }); }
};

exports.updateRule = async (req,res)=> {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required'});
    const ownerModel = await require('../models/Owner').findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error:'Owner model not found'});
    const { id } = req.params;
    const rule = await SlotRule.findOne({ _id:id, owner: ownerModel._id });
    if(!rule) return res.status(404).json({ error:'Rule not found'});
    if(rule.locked) return res.status(400).json({ error:'Rule locked'});
    const { action, price, date_start, date_end, days_of_week, time_ranges, exclusions, priority, metadata } = req.body || {};
    if(action){ rule.action = action; if(action==='PRICE'){ if(price==null) return res.status(400).json({ error:'Price required'}); rule.price = price; } else { rule.price = undefined; } }
    if(date_start) rule.date_start = new Date(date_start);
    if(date_end) rule.date_end = new Date(date_end);
    if(rule.date_end < rule.date_start) return res.status(400).json({ error:'date_end before date_start'});
    if(typeof days_of_week === 'number') rule.days_of_week = days_of_week;
    if(Array.isArray(time_ranges)) rule.time_ranges = time_ranges;
    if(Array.isArray(exclusions)) rule.exclusions = exclusions.map(d=> new Date(d));
    if(priority!=null) rule.priority = priority;
    if(metadata) rule.metadata = metadata; // Update metadata if provided
    await rule.save();
    res.json({ success:true, rule });
  } catch(e){ console.error('updateRule', e); res.status(500).json({ error: e.message }); }
};

// Evaluate price/closure for a given date/time (YYYY-MM-DD, HH:MM)
exports.evaluate = async (req,res)=> {
  try {
    const { turfId, date, time } = req.query; // time HH:MM
    if(!date || !time) return res.status(400).json({ error:'date and time required'});
    const dt = new Date(date+'T00:00:00Z');
    if(isNaN(dt.getTime())) return res.status(400).json({ error:'invalid date'});
    const [hh,mm] = time.split(':').map(Number);
    if(isNaN(hh)||hh<0||hh>23||isNaN(mm)||mm<0||mm>59) return res.status(400).json({ error:'invalid time'});
    // Adjust day-of-week mapping to align with dowMask
    const dayIdx = (dt.getUTCDay() + 6) % 7; // Ensure Monday is bit 0, Sunday is bit 6

    const q = { date_start: { $lte: dt }, date_end: { $gte: dt }, days_of_week: { $bitsAllSet: (1<<dayIdx) } };
    if(turfId) q.turf = turfId;
    const rules = await SlotRule.find(q).sort({ priority:-1, updated_at:-1 });
    const targetMinutes = hh*60+mm;
    let match = null;
    for(const r of rules){
      if(r.exclusions.some(ex=> ex.toISOString().slice(0,10) === date)) continue;
      if(r.time_ranges.length===0){ match = r; break; }
      const inside = r.time_ranges.some(tr=> {
        const [sh,sm] = tr.start.split(':').map(Number); const [eh,em] = tr.end.split(':').map(Number);
        const startM = sh*60+sm; const endM = eh*60+em; // treat end exclusive
        return targetMinutes>=startM && targetMinutes<endM;
      });
      if(inside){ match = r; break; }
    }
    if(!match) return res.json({ success:true, action:'DEFAULT' });
    if(match.action==='CLOSE') return res.json({ success:true, action:'CLOSE' });
    if(match.action==='PRICE') return res.json({ success:true, action:'PRICE', price: match.price });
    res.json({ success:true, action:'DEFAULT' });
  } catch(e){ console.error('evaluate', e); res.status(500).json({ error: e.message }); }
};

// Check and cleanup old Today mode rules (called on app load)
exports.checkTodayRulesCleanup = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required'});
    const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error:'Owner model not found'});

    const todayISO = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const todayDate = startOfDay(new Date());

    // Find all rules that are ONLY for today (date_start === date_end === today)
    const todayRules = await SlotRule.find({
      owner: ownerModel._id,
      date_start: { $lte: todayDate },
      date_end: { $gte: todayDate }
    });

    // Separate rules: today-only vs. multi-day
    const todayOnlyRules = todayRules.filter(r => {
      const start = new Date(r.date_start).toISOString().slice(0, 10);
      const end = new Date(r.date_end).toISOString().slice(0, 10);
      return start === end && start === todayISO;
    });

    const oldTodayRules = todayRules.filter(r => {
      const start = new Date(r.date_start).toISOString().slice(0, 10);
      const end = new Date(r.date_end).toISOString().slice(0, 10);
      return start === end && start < todayISO; // From yesterday or earlier
    });

    // Archive old today rules to history
    if (oldTodayRules.length > 0) {
      const historyEntries = [];
      const rulesByDate = {};

      // Group by date and sport
      oldTodayRules.forEach(rule => {
        const dateKey = new Date(rule.date_start).toISOString().slice(0, 10);
        const sport = rule.metadata?.sport || 'football';
        const key = `${dateKey}-${sport}`;
        
        if (!rulesByDate[key]) {
          rulesByDate[key] = {
            date: new Date(rule.date_start),
            sportType: sport,
            rules: []
          };
        }
        rulesByDate[key].rules.push(rule.toObject());
      });

      // Create history entries
      for (const key in rulesByDate) {
        const entry = rulesByDate[key];
        historyEntries.push({
          owner: ownerModel._id,
          turf: ownerModel.turf,
          date: entry.date,
          sportType: entry.sportType,
          rules: entry.rules,
          slotCount: entry.rules.length,
          archived_at: new Date()
        });
      }

      // Save to history
      await TodaySlotHistory.insertMany(historyEntries);
      console.log(`📦 Archived ${oldTodayRules.length} old today rules to history`);

      // Delete old rules
      const deleteIds = oldTodayRules.map(r => r._id);
      await SlotRule.deleteMany({ _id: { $in: deleteIds } });
      console.log(`🗑️  Deleted ${deleteIds.length} old today rules`);
      
      // Clean up orphaned Slot documents from deleted rules
      const oldDates = [...new Set(oldTodayRules.map(r => r.date))];
      const dateObjects = oldDates.map(d => new Date(d));
      const deletedSlots = await Slot.deleteMany({
        owner,
        date: { $in: dateObjects },
        status: { $in: ['available', 'closed'] } // Don't touch booked/reserved
      });
      console.log(`🧹 Cleaned ${deletedSlots.deletedCount} orphaned Slot documents`);
    }

    res.json({
      success: true,
      archivedCount: oldTodayRules.length,
      currentTodayRules: todayOnlyRules.length,
      message: oldTodayRules.length > 0 ? 'Old rules archived and cleaned' : 'No cleanup needed'
    });

  } catch(e){ console.error('checkTodayRulesCleanup', e); res.status(500).json({ error: e.message }); }
};

// Check and cleanup old Week mode rules (weeks that have ended)
exports.checkWeekRulesCleanup = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Owner role required'});
    const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error:'Owner model not found'});

    const today = startOfDay(new Date());

    // Find all week rules that have ended (date_end < today)
    const pastWeekRules = await SlotRule.find({
      owner: ownerModel._id,
      mode: 'week',
      date_end: { $lt: today }
    });

    console.log(`🔍 Found ${pastWeekRules.length} past week rules to clean`);

    if (pastWeekRules.length > 0) {
      // Group by date range and sport for logging
      const grouped = {};
      pastWeekRules.forEach(rule => {
        const start = new Date(rule.date_start).toISOString().slice(0, 10);
        const end = new Date(rule.date_end).toISOString().slice(0, 10);
        const sport = rule.metadata?.sport || 'unknown';
        const key = `${start}_${end}_${sport}`;
        if (!grouped[key]) grouped[key] = { start, end, sport, count: 0 };
        grouped[key].count++;
      });

      console.log('📦 Week rules by range:');
      Object.values(grouped).forEach(g => {
        console.log(`   ${g.start} to ${g.end} (${g.sport}): ${g.count} rules`);
      });

      // Delete past week rules
      const deleteIds = pastWeekRules.map(r => r._id);
      await SlotRule.deleteMany({ _id: { $in: deleteIds } });
      console.log(`🗑️  Deleted ${deleteIds.length} past week rules`);

      // Also clean associated Slot documents
      const pastDates = [...new Set(pastWeekRules.flatMap(r => {
        const dates = [];
        const start = new Date(r.date_start);
        const end = new Date(r.date_end);
        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
          dates.push(new Date(d));
        }
        return dates;
      }))];

      if (pastDates.length > 0) {
        const deletedSlots = await Slot.deleteMany({
          owner: ownerModel._id,
          date: { $in: pastDates },
          status: { $in: ['available', 'closed'] } // Preserve booked/reserved
        });
        console.log(`🧹 Cleaned ${deletedSlots.deletedCount} old Slot documents`);
      }
    }

    res.json({
      success: true,
      deletedRules: pastWeekRules.length,
      message: pastWeekRules.length > 0 ? 'Past week rules cleaned' : 'No cleanup needed'
    });

  } catch(e){ console.error('checkWeekRulesCleanup', e); res.status(500).json({ error: e.message }); }
};

// Get category prices (hourly prices from actual Slot documents for Today mode)
// Price stored in each slot IS the hourly rate (regardless of slot duration)
exports.getCategoryPrices = async (req, res) => {
  console.log('========================================');
  console.log('[getCategoryPrices] ENDPOINT HIT!');
  console.log('[getCategoryPrices] Query params:', req.query);
  console.log('[getCategoryPrices] User from token:', req.user);
  console.log('========================================');
  
  try {
    const ownerJwt = req.user;
    if (ownerJwt?.role !== 'owner') {
      console.log('[getCategoryPrices] REJECTED: Not an owner role');
      return res.status(403).json({ error: 'Owner role required' });
    }
    const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if (!ownerModel) {
      console.log('[getCategoryPrices] REJECTED: Owner model not found for ownerId:', ownerJwt.ownerId);
      return res.status(404).json({ error: 'Owner model not found' });
    }

    const { sport } = req.query;
    const todayISO = new Date().toISOString().slice(0, 10);
    const todayDate = startOfDay(new Date());

    console.log(`[getCategoryPrices] Fetching prices for sport: ${sport || 'all'}, date: ${todayISO}`);

    // Query ALL slots for today (including closed to determine category status)
    const baseQuery = {
      owner: ownerModel._id,
      date: { $gte: todayDate, $lt: new Date(todayDate.getTime() + 86400000) } // Today only
    };

    // Filter by sport if specified
    if (sport && sport !== 'all') {
      baseQuery.sportType = sport;
    }

    console.log('[getCategoryPrices] 📝 Querying ALL SLOTS for prices and status');
    console.log('[getCategoryPrices] 🔍 Query:', JSON.stringify(baseQuery, null, 2));
    
    // Get all slots (price field stores HOURLY rate regardless of duration)
    const allSlots = await Slot.find(baseQuery).select('category price status').lean();
    console.log(`[getCategoryPrices] ✅ Found ${allSlots.length} total slots`);

    // Group slots by category
    const categoryData = {
      offpeak: { prices: [], closedCount: 0, totalCount: 0 },
      morning: { prices: [], closedCount: 0, totalCount: 0 },
      afternoon: { prices: [], closedCount: 0, totalCount: 0 },
      evening: { prices: [], closedCount: 0, totalCount: 0 }
    };

    allSlots.forEach(slot => {
      const cat = slot.category;
      if (cat && categoryData[cat]) {
        categoryData[cat].totalCount++;
        if (slot.status === 'closed') {
          categoryData[cat].closedCount++;
        } else if (slot.price > 0) {
          // Price is the hourly rate (same for 30/60/120 min slots)
          categoryData[cat].prices.push(slot.price);
        }
      }
    });

    // Build response with prices and closed status
    const categoryPrices = {
      offpeak: null,
      morning: null,
      afternoon: null,
      evening: null
    };
    
    const categoryStatus = {
      offpeak: 'available',
      morning: 'available',
      afternoon: 'available',
      evening: 'available'
    };

    Object.keys(categoryData).forEach(cat => {
      const data = categoryData[cat];
      
      // Determine if category is closed (all slots in category are closed)
      if (data.totalCount > 0 && data.closedCount === data.totalCount) {
        categoryStatus[cat] = 'closed';
        console.log(`[getCategoryPrices] ${cat}: CLOSED (${data.closedCount}/${data.totalCount} slots closed)`);
      } else if (data.prices.length > 0) {
        // Get the most common price (mode) for accuracy
        const priceFreq = {};
        data.prices.forEach(p => { priceFreq[p] = (priceFreq[p] || 0) + 1; });
        const mostCommonPrice = Object.entries(priceFreq).sort((a, b) => b[1] - a[1])[0];
        categoryPrices[cat] = parseInt(mostCommonPrice[0]);
        console.log(`[getCategoryPrices] ${cat}: ₹${categoryPrices[cat]}/hour (from ${data.prices.length} priced slots)`);
      } else if (data.totalCount === 0) {
        categoryStatus[cat] = 'no_slots';
        console.log(`[getCategoryPrices] ${cat}: NO SLOTS`);
      }
    });

    console.log('[getCategoryPrices] Final prices:', categoryPrices);
    console.log('[getCategoryPrices] Category status:', categoryStatus);

    res.json({ 
      success: true, 
      categoryPrices,
      categoryStatus,
      slotCount: allSlots.length,
      timestamp: new Date().toISOString()
    });
  } catch (e) {
    console.error('getCategoryPrices error:', e);
    res.status(500).json({ error: e.message });
  }
};

// Save category discounts (multi-hour pricing)
exports.saveCategoryDiscounts = async (req, res) => {
  try {
    console.log('\n🔵 ========== SAVE CATEGORY DISCOUNTS CALLED ==========');
    console.log('📥 Request body:', JSON.stringify(req.body, null, 2));
    
    const ownerJwt = req.user;
    console.log('👤 User JWT:', ownerJwt);
    
    if (ownerJwt?.role !== 'owner') {
      console.log('❌ Not an owner role');
      return res.status(403).json({ error: 'Owner role required' });
    }
    
    const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if (!ownerModel) {
      console.log('❌ Owner model not found');
      return res.status(404).json({ error: 'Owner model not found' });
    }
    console.log('✅ Found owner:', ownerModel.email);

    // Support both old and new payload formats
    const { sport, discounts: discountConfig } = req.body;
    const config = discountConfig || req.body; // Fallback for old format
    
    if (!config || (!config.offpeak && !config.morning && !config.afternoon && !config.evening)) {
      console.log('❌ No valid discount config in request');
      return res.status(400).json({ error: 'discountConfig required' });
    }
    
    const sportKey = sport || 'all';
    console.log('🏀 Sport:', sportKey);
    console.log('📊 Discount config received:', Object.keys(config).filter(k => ['offpeak','morning','afternoon','evening'].includes(k)));

    // Find or create CategoryPricing document for this owner/sport
    let categoryPricing = await CategoryPricing.findOne({ 
      owner: ownerModel._id, 
      sport: sportKey 
    });

    if (!categoryPricing) {
      console.log('📝 Creating new CategoryPricing document...');
      categoryPricing = new CategoryPricing({
        owner: ownerModel._id,
        sport: sportKey,
        categories: {}
      });
    } else {
      console.log('📝 Updating existing CategoryPricing document...');
    }

    // Process and save each category's discounts
    const savedDiscounts = [];
    
    for (const category of ['offpeak', 'morning', 'afternoon', 'evening']) {
      const categoryConfig = config[category];
      if (!categoryConfig) continue;
      
      const basePrice = parseFloat(categoryConfig.basePrice) || 0;
      const finalPrices = categoryConfig.finalPrices || {};
      const discountsMap = categoryConfig.discounts || {};
      
      console.log(`\n🔄 Processing category: ${category}`);
      console.log('   Base price:', basePrice);
      console.log('   Final prices:', JSON.stringify(finalPrices, null, 2));
      console.log('   Discounts:', JSON.stringify(discountsMap, null, 2));
      
      // Update the category in the document
      if (!categoryPricing.categories) {
        categoryPricing.categories = {};
      }
      if (!categoryPricing.categories[category]) {
        categoryPricing.categories[category] = {};
      }
      
      // Update fields
      categoryPricing.categories[category].basePrice = basePrice;
      categoryPricing.categories[category].selectedHours = categoryConfig.selectedHours || 2;
      categoryPricing.categories[category].selectedMinutes = categoryConfig.selectedMinutes || 0;
      
      // Store finalPrices as plain object (Mixed type in schema allows keys with dots like "2.0")
      const finalPricesObj = {};
      for (const [key, value] of Object.entries(finalPrices)) {
        const numericValue = typeof value === 'string' ? parseFloat(value) : value;
        if (!isNaN(numericValue)) {
          finalPricesObj[key] = numericValue;
        }
      }
      categoryPricing.categories[category].finalPrices = finalPricesObj;
      
      // Store discounts as plain object (Mixed type in schema allows keys with dots like "2.0")
      const discountsObj = {};
      for (const [key, value] of Object.entries(discountsMap)) {
        const numericValue = typeof value === 'string' ? parseFloat(value) : value;
        if (!isNaN(numericValue)) {
          discountsObj[key] = numericValue;
        }
      }
      categoryPricing.categories[category].discounts = discountsObj;

      // Track saved discounts for response
      for (const [durationKey, finalPrice] of Object.entries(finalPrices)) {
        const totalHours = parseFloat(durationKey);
        if (totalHours <= 1) continue; // Skip 1 hour - that's base price
        
        const numericFinalPrice = typeof finalPrice === 'string' ? parseFloat(finalPrice) : finalPrice;
        const autoPrice = Math.round(basePrice * totalHours);
        const discountAmount = autoPrice - numericFinalPrice;
        
        if (discountAmount > 0) {
          savedDiscounts.push({
            sport: sportKey,
            category,
            durationHours: totalHours,
            basePrice,
            autoPrice,
            finalPrice: numericFinalPrice,
            discountAmount,
            discountPercent: Math.round((discountAmount / autoPrice) * 100)
          });
          console.log(`   ✅ Saved ${totalHours}h: ₹${numericFinalPrice} (was ₹${autoPrice}, save ₹${discountAmount})`);
        }
      }
    }

    // Mark nested object as modified (required for Mongoose to detect changes in Maps)
    categoryPricing.markModified('categories');
    
    // Save to database
    await categoryPricing.save();
    console.log('\n💾 SAVED TO DATABASE: CategoryPricing document updated');
    console.log('   Document ID:', categoryPricing._id);

    console.log('\n📊 SUMMARY:');
    console.log('   Sport:', sportKey);
    console.log('   Discounts saved:', savedDiscounts.length);
    savedDiscounts.forEach(d => {
      console.log(`   - ${d.category} ${d.durationHours}h: ₹${d.finalPrice} (${d.discountPercent}% off)`);
    });
    console.log('🔵 ========================================\n');

    res.json({
      success: true,
      message: 'Multi-hour discounts saved to database',
      sport: sportKey,
      documentId: categoryPricing._id,
      discountsSaved: savedDiscounts.length,
      discounts: savedDiscounts
    });

  } catch (e) {
    console.error('❌ saveCategoryDiscounts error:', e);
    console.error('Stack trace:', e.stack);
    res.status(500).json({ error: e.message });
  }
};

// Sync Slot documents when SlotRule changes (Today mode)
exports.syncSlotsFromRules = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error: 'Owner role required' });
    
    const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error: 'Owner not found' });

    const { date, unitIds, rules } = req.body;
    if(!date) return res.status(400).json({ error: 'date required' });

    console.log('\n🔵 ========== SYNC SLOTS FROM RULES STARTED ==========');
    console.log('📥 Request payload:', { date, unitIdsCount: unitIds?.length, rulesCount: rules?.length });

    // Match the date format used during slot generation - use UTC midnight
    const dateStr = date.includes('T') ? date.split('T')[0] : date;
    const dateStart = new Date(dateStr + 'T00:00:00.000Z');
    const dateEnd = new Date(dateStart);
    dateEnd.setUTCDate(dateEnd.getUTCDate() + 1);

    console.log('📅 Date conversion:');
    console.log('   Input date string:', date);
    console.log('   Extracted dateStr:', dateStr);
    console.log('   dateStart (UTC):', dateStart.toISOString());
    console.log('   dateEnd (UTC):', dateEnd.toISOString());

    let updateCount = 0;

    // 🎯 CRITICAL FIX: Sort rules by priority to prevent overwrites
    // Base prices must apply FIRST, then specific categories (morning/afternoon/evening/offpeak)
    // This ensures specific categories override base prices, not vice versa
    const categoryPriority = {
      'base': 1,           // Apply first (lowest priority)
      'offpeak': 2,        // Then offpeak
      'morning': 3,        // Then morning
      'afternoon': 4,      // Then afternoon
      'evening': 5         // Then evening (highest priority)
    };
    
    const sortedRules = [...rules].sort((a, b) => {
      const aCat = a.metadata?.category || 'base';
      const bCat = b.metadata?.category || 'base';
      const aPriority = categoryPriority[aCat] || 99;
      const bPriority = categoryPriority[bCat] || 99;
      return aPriority - bPriority; // Lower priority number = apply first
    });
    
    console.log('🎯 Rules sorted by priority (base → specific categories)');
    console.log('   Order:', sortedRules.map(r => r.metadata?.category || 'base').join(' → '));

    // Process each rule IN PRIORITY ORDER
    for(let i = 0; i < sortedRules.length; i++) {
      const rule = sortedRules[i];
      const { action, price, time_ranges, unit, metadata } = rule;  // Extract metadata

      console.log('\n🔄 Processing rule', (i+1) + '/' + sortedRules.length + ':', { 
        action, 
        price, 
        unit, 
        time_ranges_count: time_ranges?.length || 0,
        category: metadata?.category || 'none',
        sport: metadata?.sport || 'unknown'
      });

      // Build query - simple approach for Today mode
      const query = {
        owner: ownerModel._id,
        date: { $gte: dateStart, $lt: dateEnd },
        status: { $in: ['available', 'closed'] } // Protect booked/reserved
      };

      if(unit) query.unit = unit;

      console.log('📦 Query object:', JSON.stringify({
        owner: ownerModel._id.toString(),
        date: { $gte: query.date.$gte.toISOString(), $lt: query.date.$lt.toISOString() },
        unit: query.unit?.toString() || 'all',
        status: query.status
      }, null, 2));

      // Check how many documents match BEFORE updating
      const matchCount = await Slot.countDocuments(query);
      console.log('🔍 Documents matching query:', matchCount);

      if(matchCount === 0) {
        console.log('⚠️ WARNING: No documents match this query!');
        console.log('   Checking sample slot dates in DB...');
        const sampleSlots = await Slot.find({ owner: ownerModel._id }).limit(3).select('date unit').lean();
        console.log('   Sample slots:', sampleSlots.map(s => ({ date: s.date.toISOString(), unit: s.unit?.toString() })));
        
        // 🔄 SYNC FIX: Generate slots from rules if none exist
        console.log('\n🔄 ========== AUTO-GENERATING SLOTS FROM RULES ==========');
        console.log('💡 No slots found for this date - generating from SlotRules...');
        
        try {
          // Collect unique units from rules
          const ruleUnits = [...new Set(rules.filter(r => r.unit).map(r => r.unit))];
          const targetUnitIds = unitIds && unitIds.length > 0 ? unitIds : ruleUnits;
          
          // Delete any existing slots for this date/units before regenerating
          // This prevents duplicates when rules change
          const deleteQuery = {
            owner: ownerModel._id,
            date: { $gte: dateStart, $lt: dateEnd },
            unit: { $in: targetUnitIds }
          };
          const deleteResult = await Slot.deleteMany(deleteQuery);
          if(deleteResult.deletedCount > 0) {
            console.log(`🗑️ Deleted ${deleteResult.deletedCount} existing slots before regeneration`);
          }
          
          // Extract pricing information from all rules
          const basePriceRule = rules.find(r => r.action === 'PRICE' && r.metadata?.category === 'base');
          const anyPriceRule = rules.find(r => r.action === 'PRICE');
          const hourlyRate = basePriceRule?.price || anyPriceRule?.price || 100;
          
          // singleDayPricing format: keyed by duration ('30', '60', '120')
          // Price is per HOUR - store the SAME hourly rate for all durations
          // When user books, final price = hourlyRate * (duration / 60)
          const singleDayPricing = {
            '30': hourlyRate,   // Store hourly rate (booking will calculate actual cost)
            '60': hourlyRate,   // Store hourly rate
            '120': hourlyRate   // Store hourly rate
          };
          
          console.log('📊 Extracted pricing from rules:', singleDayPricing);
          console.log('🏢 Units to generate for:', targetUnitIds.length);
          
          // Get full unit details for sportType determination
          let unitDetails = [];
          if(targetUnitIds.length > 0) {
            const TurfUnit = require('../models/TurfUnit');
            unitDetails = await TurfUnit.find({ _id: { $in: targetUnitIds } }).populate('sportId').lean();
          }
          
          // Call existing slot generation helper
          const { performSlotGeneration } = require('./slotGenerationHelper');
          const genStats = await performSlotGeneration({
            owner: ownerModel,
            targetUnits: targetUnitIds.length > 0 ? targetUnitIds : [null],
            unitDetails: unitDetails,
            from: dateStart,
            to: dateStart,
            durations: [30, 60, 120],
            singleDayPricing: singleDayPricing,
            patternPricing: null,
            eveningHour: 18,
            closeHours: [],
            normManage: []
          });
          
          console.log('✅ Slot generation completed!');
          console.log('📊 Generation stats:', {
            constructed: genStats.constructed,
            inserted: genStats.insertedCount,
            duplicates: genStats.dupCount,
            skipped: genStats.skippedNoPrice
          });
          
          if(genStats.insertedCount > 0) {
            console.log('🎉 Successfully created', genStats.insertedCount, 'slots from rules!');
            console.log('🔄 Now applying exact prices and categories from rules...');
          } else {
            console.log('⚠️ No slots were inserted (possibly duplicates)');
          }
          
          console.log('🏁 ========== AUTO-GENERATION COMPLETE ==========\n');
        } catch(genError) {
          console.error('❌ Slot generation failed:', genError.message);
          console.error('   Will continue with normal sync (update existing slots only)');
          console.error('   Error details:', genError);
        }
      }

      // Update based on action
      let updateData = {};
      if(action === 'CLOSE') {
        // Don't overwrite time-based category - only update status and price
        updateData = { 
          status: 'closed', 
          price: 0
        };
        console.log('📊 Update data (CLOSE):', { status: 'closed', price: 0, category: metadata?.category, preserving_time_category: true });
      } else if(action === 'PRICE') {
        // Don't overwrite time-based category - only update status and price
        updateData = { 
          status: 'available', 
          price
        };
        console.log('📊 Update data (PRICE):', { status: 'available', price, category: metadata?.category, preserving_time_category: true });
      }

      console.log('📝 Update data:', updateData);
      console.log('📝 Rule category:', metadata?.category, 'Action:', action);
      
      // ❌ DO NOT filter by category - it prevents time-based rules from working!
      // Slots are generated with default categories (day/evening) based on time,
      // but rules specify custom categories (offpeak/base). Time range matching is sufficient.
      const ruleCategory = metadata?.category;
      console.log('📋 Category in rule metadata:', ruleCategory || 'none', '(not used for filtering - time range only)');

      // Apply time range filtering
      let finalUpdateCount = 0;
      if(time_ranges && time_ranges.length > 0) {
        console.log('⏰ Filtering by time ranges:', time_ranges.length, 'ranges');
        
        // Process each time range separately
        for(const range of time_ranges) {
          const [startHour, startMin] = range.start.split(':').map(Number);
          const [endHour, endMin] = range.end.split(':').map(Number);
          
          // Create time-based query filters
          const rangeQuery = { ...query };
          
          // CRITICAL FIX: The 'date' field stores IST date (e.g., Feb 4 00:00:00 UTC means Feb 4 IST)
          // Slot startTime/endTime are in UTC. For an IST day, slots span:
          //   - Feb 3 18:30 UTC (00:00 IST) to Feb 4 18:30 UTC (00:00 IST next day)
          //
          // The time_ranges from frontend are ALREADY in UTC format!
          // So we need to pick the correct UTC date based on the time:
          //   - UTC 18:30-23:59 → these are early morning IST (00:00-05:29) → use PREVIOUS day
          //   - UTC 00:00-18:29 → these are rest of IST day (05:30-23:59) → use SAME day as dateStart
          
          // Convert startHour:startMin to total minutes for easier comparison
          const startMinutes = startHour * 60 + startMin;
          const IST_OFFSET_MINUTES = 330; // 5:30 = 330 minutes
          
          // If UTC time >= 18:30 (1110 minutes), it's early morning IST - use previous day
          // Otherwise, it's the same day as the IST date
          let baseDate = new Date(dateStart);
          if(startMinutes >= IST_OFFSET_MINUTES + 720) { 
            // startMinutes >= 1110 means UTC 18:30+ which is IST 00:00+
            // But wait - 18:30 UTC = 00:00 IST (next day)
            // So for times 18:30-23:59 UTC, they belong to the IST day that starts at 18:30 UTC the previous calendar day
            baseDate.setUTCDate(baseDate.getUTCDate() - 1);
            console.log(`   📅 UTC time ${range.start} is early morning IST → using previous UTC date ${baseDate.toISOString().split('T')[0]}`);
          } else {
            // Times 00:00-18:29 UTC are on the same UTC calendar day as the IST date
            console.log(`   📅 UTC time ${range.start} is afternoon/evening IST → using same UTC date ${baseDate.toISOString().split('T')[0]}`);
          }
          
          const rangeStart = new Date(baseDate);
          rangeStart.setUTCHours(startHour, startMin, 0, 0);
          
          const rangeEnd = new Date(baseDate);
          rangeEnd.setUTCHours(endHour, endMin, 0, 0);
          
          // If range crosses midnight (e.g., 19:30-00:30 or 23:00-01:00), handle specially
          if(endHour < startHour || (endHour === startHour && endMin < startMin)) {
            rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 1);
            console.log(`   🌙 Range crosses midnight - end time is next day`);
          }
          
          // Match slots that OVERLAP with the time range (not just slots starting within it)
          // A slot overlaps if: slot.startTime < rangeEnd AND slot.endTime > rangeStart
          rangeQuery.startTime = { $lt: rangeEnd };
          rangeQuery.endTime = { $gt: rangeStart };
          
          console.log(`   Range ${range.start}-${range.end}: ${rangeStart.toISOString()} to ${rangeEnd.toISOString()}`);
          
          const rangeResult = await Slot.updateMany(rangeQuery, { $set: updateData });
          console.log(`   ✅ Range query executed:`);
          console.log(`      startTime < ${rangeEnd.toISOString()}`);
          console.log(`      endTime > ${rangeStart.toISOString()}`);
          console.log(`      Matched: ${rangeResult.matchedCount}, Modified: ${rangeResult.modifiedCount}`);
          console.log(`      ${rangeResult.modifiedCount === 0 && rangeResult.matchedCount > 0 ? '(Slots already have this value - no changes needed)' : ''}`);
          finalUpdateCount += rangeResult.modifiedCount;
        }
      } else {
        // No time ranges - update all matching slots
        console.log('⚠️ No time ranges - updating ALL slots for this date/unit');
        const result = await Slot.updateMany(query, { $set: updateData });
        console.log(`   ✅ Matched ${result.matchedCount} slots, Modified ${result.modifiedCount} slots`);
        console.log(`      ${result.modifiedCount === 0 && result.matchedCount > 0 ? '(Slots already have this value - no changes needed)' : ''}`);
        finalUpdateCount = result.modifiedCount;
      }
      
      console.log('✅ Total slots updated for this rule:', finalUpdateCount);
      updateCount += finalUpdateCount;
    }

    console.log('\n🏁 ========== SYNC COMPLETE ==========');
    console.log('📊 Total slots updated:', updateCount);
    console.log('📋 Rules processed:', sortedRules.length);
    console.log('🏷️ Categories applied:', [...new Set(sortedRules.map(r => r.metadata?.category || 'none'))].join(', '));
    
    // 🔍 VERIFICATION: Check actual database state
    console.log('\n🔍 VERIFICATION - Checking database state:');
    const allSlots = await Slot.find({
      owner: ownerModel._id,
      date: { $gte: dateStart, $lt: dateEnd }
    })
    .sort({ startTime: 1 })
    .select('startTime status price')
    .lean();
    
    const statusCounts = {
      closed: allSlots.filter(s => s.status === 'closed').length,
      available: allSlots.filter(s => s.status === 'available').length,
      booked: allSlots.filter(s => s.status === 'booked').length
    };
    console.log('   📊 Status counts (total:', allSlots.length, 'slots)');
    console.log('      🔴 Closed:', statusCounts.closed);
    console.log('      🟢 Available:', statusCounts.available);
    console.log('      🟣 Booked:', statusCounts.booked);
    
    console.log('\n   📋 First 20 slots:');
    allSlots.slice(0, 20).forEach(s => {
      const start = new Date(s.startTime);
      const hour = start.getUTCHours();
      const min = start.getUTCMinutes();
      const statusIcon = s.status === 'closed' ? '🔴' : s.status === 'available' ? '🟢' : '🟣';
      console.log(`   ${statusIcon} ${hour.toString().padStart(2,'0')}:${min.toString().padStart(2,'0')} UTC - ${s.status.padEnd(10)} ₹${s.price}`);
    });
    
    console.log('🔵 ========================================\n');
    res.json({ success: true, updated: updateCount });
  } catch(e) {
    console.error('syncSlotsFromRules error', e);
    res.status(500).json({ error: e.message });
  }
};

// Reset Slot documents when rules deleted (Today mode)
exports.resetSlotsForDate = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error: 'Owner role required' });
    
    const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if(!ownerModel) return res.status(404).json({ error: 'Owner not found' });

    const { date, unitIds } = req.body;
    if(!date) return res.status(400).json({ error: 'date required' });

    console.log('\n🗑️ ========== RESET SLOTS FOR DATE STARTED ==========');
    console.log('📥 Request payload:', { date, unitIdsCount: unitIds?.length });

    // Match the date format used during slot generation
    // Slots are created with date field = startOfDay(slotStart), which creates
    // local timezone midnight. We need to match that exact timestamp.
    const dateStr = date.includes('T') ? date.split('T')[0] : date;
    const dateStart = new Date(dateStr + 'T00:00:00.000Z');
    const dateEnd = new Date(dateStart);
    dateEnd.setUTCDate(dateEnd.getUTCDate() + 1);

    console.log('📅 Date conversion:');
    console.log('   Input date string:', date);
    console.log('   Extracted dateStr:', dateStr);
    console.log('   dateStart (UTC):', dateStart.toISOString());
    console.log('   dateEnd (UTC):', dateEnd.toISOString());

    const query = {
      owner: ownerModel._id,
      date: { $gte: dateStart, $lt: dateEnd }, // Range query to handle timezone variations
      status: { $in: ['available', 'closed'] } // Protect booked/reserved
    };

    if(unitIds && unitIds.length) {
      query.unit = { $in: unitIds };
    }

    console.log('📦 Delete query:', JSON.stringify({
      owner: ownerModel._id.toString(),
      date: { $gte: query.date.$gte.toISOString(), $lt: query.date.$lt.toISOString() },
      unit: unitIds?.length ? unitIds.length + ' units' : 'all',
      status: query.status
    }, null, 2));

    // Check how many documents will be deleted
    const matchCount = await Slot.countDocuments(query);
    console.log('🔍 Documents matching delete query:', matchCount);

    // Delete slots for reset
    const result = await Slot.deleteMany(query);
    
    console.log('✅ Delete result:', {
      deletedCount: result.deletedCount,
      acknowledged: result.acknowledged
    });
    console.log('🏁 ========== RESET COMPLETE ==========\n');

    res.json({ 
      success: true, 
      deleted: result.deletedCount,
      date: date,
      units: unitIds?.length || 0,
      message: `Reset ${result.deletedCount} slots for ${date}`
    });
  } catch(e) {
    console.error('resetSlotsForDate error', e);
    res.status(500).json({ error: e.message });
  }
};

// Deprecated duplicated block removed for clarity.

// Archive old slots to TodaySlotHistory
exports.archiveOldSlots = async (req, res) => {
  try {
    console.log('\n📦 ========== ARCHIVE OLD SLOTS STARTED ==========');

    const ownerJwt = req.user;
    if (ownerJwt?.role !== 'owner') {
      return res.status(403).json({ error: 'Only owners can archive slots' });
    }

    const ownerModel = await Owner.findOne({ ownerId: ownerJwt?.ownerId });
    if (!ownerModel) return res.status(404).json({ error: 'Owner not found' });

    // Get cutoff date from request or default to yesterday
    const { beforeDate } = req.body;
    const cutoffDate = beforeDate ? new Date(beforeDate) : new Date();
    cutoffDate.setHours(0, 0, 0, 0); // Start of day

    console.log('📅 Archiving slots before:', cutoffDate.toISOString());

    // Find old slots to archive (only available/closed, not booked)
    const oldSlots = await Slot.find({
      owner: ownerModel._id,
      date: { $lt: cutoffDate },
      status: { $in: ['available', 'closed'] }
    }).lean();

    console.log('🔍 Found', oldSlots.length, 'old slots to archive');

    if (oldSlots.length === 0) {
      console.log('✅ No slots to archive');
      console.log('🏁 ========== ARCHIVE COMPLETE ==========\n');
      return res.json({
        success: true,
        archived: 0,
        deleted: 0,
        message: 'No slots to archive'
      });
    }

    // Group by date and sport for TodaySlotHistory
    const historyMap = new Map();
    
    oldSlots.forEach(slot => {
      const dateKey = slot.date.toISOString().split('T')[0];
      const sport = slot.metadata?.sport || 'unknown';
      const key = `${dateKey}-${sport}`;

      if (!historyMap.has(key)) {
        historyMap.set(key, {
          owner: ownerModel._id,
          turf: ownerModel.turf,
          date: slot.date,
          sportType: sport,
          rules: [],
          slotCount: 0,
          slots: []
        });
      }

      const entry = historyMap.get(key);
      entry.slotCount++;
      entry.slots.push(slot);
    });

    console.log('📊 Grouped into', historyMap.size, 'history entries');

    // Create TodaySlotHistory records
    const historyDocs = Array.from(historyMap.values()).map(entry => ({
      owner: entry.owner,
      turf: entry.turf,
      date: entry.date,
      sportType: entry.sportType,
      rules: entry.rules,
      slotCount: entry.slotCount
    }));

    const insertedHistory = await TodaySlotHistory.insertMany(historyDocs);
    console.log('✅ Created', insertedHistory.length, 'history records');

    // Delete archived slots
    const slotIds = oldSlots.map(s => s._id);
    const deleteResult = await Slot.deleteMany({
      _id: { $in: slotIds }
    });

    console.log('🗑️ Deleted', deleteResult.deletedCount, 'archived slots');
    console.log('🏁 ========== ARCHIVE COMPLETE ==========\n');

    res.json({
      success: true,
      archived: insertedHistory.length,
      deleted: deleteResult.deletedCount,
      beforeDate: cutoffDate.toISOString(),
      message: `Archived ${deleteResult.deletedCount} slots into ${insertedHistory.length} history records`
    });
  } catch (e) {
    console.error('archiveOldSlots error', e);
    res.status(500).json({ error: e.message });
  }
};

// Get archived slot history
exports.getSlotHistory = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if (ownerJwt?.role !== 'owner') {
      return res.status(403).json({ error: 'Only owners can view history' });
    }

    const ownerModel = await Owner.findOne({ ownerId: ownerJwt?.ownerId });
    if (!ownerModel) return res.status(404).json({ error: 'Owner not found' });

    const { startDate, endDate, sport } = req.query;

    const query = { owner: ownerModel._id };

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }

    if (sport) {
      query.sportType = sport;
    }

    const history = await TodaySlotHistory.find(query)
      .sort({ date: -1 })
      .limit(100)
      .lean();

    res.json({
      success: true,
      count: history.length,
      history
    });
  } catch (e) {
    console.error('getSlotHistory error', e);
    res.status(500).json({ error: e.message });
  }
};
