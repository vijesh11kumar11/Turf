const Slot = require('../models/Slot');
const Owner = require('../models/Owner');
const User = require('../models/User');

// Rule-based management additions
const SlotRule = require('../models/SlotRule');
const TodaySlotHistory = require('../models/TodaySlotHistory');

// Helper to floor date to midnight local
function startOfDay(d){ const dt = new Date(d); dt.setHours(0,0,0,0); return dt; }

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
      console.log('🏁 ========== GENERATE SLOTS COMPLETE ==========\n');
    }
    const hardCap = parseInt(process.env.SLOT_GENERATION_HARD_CAP||'10000',10);
    res.json({
      success:true,
      created: stats.insertedCount,
      duplicates: stats.dupCount,
      skippedNoPrice: stats.skippedNoPrice,
      otherErrors: stats.otherErrors,
      range:{ from: from.toISOString().slice(0,10), to: to.toISOString().slice(0,10) },
      units: targetUnits.length,
      capped: stats.constructed > hardCap
    });
  } catch(err){
    console.error('generateSlots error', err);
    res.status(500).json({ error:'Internal server error'});
  }
};

// Public list slots for a turf/date range
exports.listPublicSlots = async (req,res) => {
  try {
    const { turfId, from, to, date } = req.query;
    const ownerView = false; // future flag
  let q = { status: { $in:['available','reserved','booked'] } };
    if(turfId) q.turf = turfId;
    let fromDate, toDate;
    if(date){
      fromDate = startOfDay(new Date(date));
      toDate = new Date(fromDate); toDate.setDate(toDate.getDate()+1);
    } else {
      fromDate = from? startOfDay(new Date(from)): startOfDay(new Date());
      toDate = to? startOfDay(new Date(to)) : new Date(fromDate); toDate.setDate(toDate.getDate()+7);
    }
    q.startTime = { $gte: fromDate, $lt: toDate };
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
      } else {
        toDate = new Date(fromDate);
        toDate.setDate(toDate.getDate()+7);
      }
    }
  const q = { owner: owner._id, startTime: { $gte: fromDate, $lt: toDate } };
  console.log('Owner list slots query', { fromDate, toDate, statusFilter: status, owner: owner._id });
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

// Get category prices (1-hour prices from SlotRules for Today mode)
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

    // Find today's SlotRules with PRICE action
    const ruleQuery = {
      owner: ownerModel._id,
      action: 'PRICE',
      date_start: { $lte: todayDate },
      date_end: { $gte: todayDate }
    };

    // Filter by sport if specified (skip if 'all')
    if (sport && sport !== 'all') {
      ruleQuery['metadata.sport'] = sport;
    }

    console.log('[getCategoryPrices] 📝 Exact query:', JSON.stringify(ruleQuery, null, 2));
    console.log('[getCategoryPrices] 🗄️  DB Name:', mongoose.connection.name);
    console.log('[getCategoryPrices] 🗄️  DB Host:', mongoose.connection.host);
    
    // Test 1: Query with all filters
    const priceRules = await SlotRule.find(ruleQuery).select('price time_ranges');
    console.log(`[getCategoryPrices] ✅ Found ${priceRules.length} price rules WITH filters`);
    
    // Test 2: Query with just owner filter (no date, no sport)
    const testRulesOwnerOnly = await SlotRule.find({ owner: ownerModel._id });
    console.log(`[getCategoryPrices] 🧪 Test: Found ${testRulesOwnerOnly.length} rules for this owner (any date, any sport)`);
    
    // Test 3: Query with no filters at all
    const testRulesAll = await SlotRule.find({ action: 'PRICE' });
    console.log(`[getCategoryPrices] 🧪 Test: Found ${testRulesAll.length} PRICE rules in entire database`);

    // Helper to convert time string to minutes (e.g., "06:00" -> 360)
    const timeToMinutes = (timeStr) => {
      const [hours, mins] = timeStr.split(':').map(Number);
      return hours * 60 + mins;
    };

    // Helper to check if time range overlaps with category
    const rangeOverlapsCategory = (startMins, endMins, catStart, catEnd) => {
      // Handle wrap-around for evening (6 PM to 1 AM)
      if (catEnd < catStart) {
        // Category wraps midnight
        return (startMins >= catStart || startMins < catEnd) || (endMins >= catStart || endMins < catEnd) || (startMins < catStart && endMins > catEnd);
      }
      // Normal case: check overlap
      return !(endMins <= catStart || startMins >= catEnd);
    };

    // Initialize category prices
    const categoryPrices = {
      offpeak: null,
      morning: null,
      afternoon: null,
      evening: null
    };

    // Parse rules and assign prices to ALL overlapping categories
    priceRules.forEach(rule => {
      if (!rule.time_ranges || rule.time_ranges.length === 0) return;
      
      rule.time_ranges.forEach(range => {
        const startMins = timeToMinutes(range.start);
        const endMins = timeToMinutes(range.end);
        
        // Check overlap with each category
        if (rangeOverlapsCategory(startMins, endMins, 60, 360) && categoryPrices.offpeak === null) {
          categoryPrices.offpeak = rule.price;
          console.log(`[getCategoryPrices] Assigned offpeak: ₹${rule.price} from rule range ${range.start}-${range.end}`);
        }
        if (rangeOverlapsCategory(startMins, endMins, 360, 720) && categoryPrices.morning === null) {
          categoryPrices.morning = rule.price;
          console.log(`[getCategoryPrices] Assigned morning: ₹${rule.price} from rule range ${range.start}-${range.end}`);
        }
        if (rangeOverlapsCategory(startMins, endMins, 720, 1080) && categoryPrices.afternoon === null) {
          categoryPrices.afternoon = rule.price;
          console.log(`[getCategoryPrices] Assigned afternoon: ₹${rule.price} from rule range ${range.start}-${range.end}`);
        }
        if ((rangeOverlapsCategory(startMins, endMins, 1080, 1440) || rangeOverlapsCategory(startMins, endMins, 0, 60)) && categoryPrices.evening === null) {
          categoryPrices.evening = rule.price;
          console.log(`[getCategoryPrices] Assigned evening: ₹${rule.price} from rule range ${range.start}-${range.end}`);
        }
      });
    });

    console.log('[getCategoryPrices] Final prices from rules:', categoryPrices);

    // 🚨 SMOKING GUN TEST - If frontend doesn't show this, it's not hitting this backend!
    res.json({ 
      success: true, 
      categoryPrices,
      TEST_BACKEND_HIT: "🔥 HIT_BACKEND_123 🔥",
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
    const ownerJwt = req.user;
    if (ownerJwt?.role !== 'owner') return res.status(403).json({ error: 'Owner role required' });
    const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if (!ownerModel) return res.status(404).json({ error: 'Owner model not found' });

    const { discountConfig } = req.body;
    if (!discountConfig) return res.status(400).json({ error: 'discountConfig required' });

    const todayISO = new Date().toISOString().slice(0, 10);
    const todayDate = startOfDay(new Date());

    // For each category, update 1-hour slots if discount is set
    const updates = [];
    
    for (const [category, config] of Object.entries(discountConfig)) {
      const oneHourDiscount = config.discounts?.['1.0'];
      const oneHourFinalPrice = config.finalPrices?.['1.0'];
      
      // If 1-hour discount exists and is different from base price, update Today mode slots
      if (oneHourDiscount && parseFloat(oneHourDiscount) > 0 && oneHourFinalPrice) {
        const updateResult = await Slot.updateMany(
          {
            owner: ownerModel._id,
            date: todayDate,
            durationMinutes: 60,
            category: category,
            status: { $ne: 'closed' }
          },
          {
            $set: { price: oneHourFinalPrice }
          }
        );
        
        updates.push({
          category,
          duration: 1,
          slotsUpdated: updateResult.modifiedCount,
          newPrice: oneHourFinalPrice
        });
      }
      
      // For 2+ hour durations, store in database for booking policy (future enhancement)
      // This would go to a CategoryPricing collection or BookingPolicy
    }

    res.json({
      success: true,
      message: 'Category discounts saved',
      updates,
      totalSlotsUpdated: updates.reduce((sum, u) => sum + u.slotsUpdated, 0)
    });

  } catch (e) {
    console.error('saveCategoryDiscounts', e);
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

    // Process each rule
    for(let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      const { action, price, time_ranges, unit, metadata } = rule;  // Extract metadata

      console.log('\n🔄 Processing rule', (i+1) + '/' + rules.length + ':', { 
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
      }

      // Update based on action
      let updateData = {};
      if(action === 'CLOSE') {
        updateData = { 
          status: 'closed', 
          price: 0,
          'metadata.category': metadata?.category || 'none'
        };
        console.log('📊 Update data (CLOSE):', { status: 'closed', price: 0, category: metadata?.category || 'none' });
      } else if(action === 'PRICE') {
        updateData = { 
          status: 'available', 
          price,
          'metadata.category': metadata?.category || 'base'
        };
        console.log('📊 Update data (PRICE):', { status: 'available', price, category: metadata?.category || 'base' });
      }

      console.log('📝 Update data:', updateData);

      const result = await Slot.updateMany(query, { $set: updateData });
      console.log('✅ Update result:', {
        matched: result.matchedCount,
        modified: result.modifiedCount,
        acknowledged: result.acknowledged
      });
      updateCount += result.modifiedCount;
    }

    console.log('\n🏁 ========== SYNC COMPLETE ==========');
    console.log('📊 Total slots updated:', updateCount);
    console.log('📋 Rules processed:', rules.length);
    console.log('🏷️ Categories applied:', [...new Set(rules.map(r => r.metadata?.category || 'none'))].join(', '));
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
