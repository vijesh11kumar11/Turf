const Slot = require('../models/Slot');
const Owner = require('../models/Owner');
const User = require('../models/User');

// Rule-based management additions
const SlotRule = require('../models/SlotRule');

// Helper to floor date to midnight local
function startOfDay(d){ const dt = new Date(d); dt.setHours(0,0,0,0); return dt; }

// Generate slots
exports.generateSlots = async (req,res) => {
  try {
  const ownerJwt = req.user; // decode from authenticate middleware
  if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Only owners can generate slots' });
  const owner = await Owner.findOne({ ownerId: ownerJwt?.ownerId });
    if(!owner) return res.status(403).json({ error:'Owner not found' });

    const { mode, startDate, endDate, durations = [30,60,120], singleDayPricing, patternPricing, eveningCutoff='18:00', closeHours = [], manageRanges = [], unitIds } = req.body;

    // Load selected units (optional). If provided, we attach unit ref to each generated slot.
    let targetUnits = [null]; // legacy path (no layout) => single bucket
    if(Array.isArray(unitIds) && unitIds.length){
      const TurfUnit = require('../models/TurfUnit');
      const units = await TurfUnit.find({ _id: { $in: unitIds }, turf: owner.turf });
      if(units.length===0) return res.status(400).json({ error:'No valid units found for this owner/turf' });
      targetUnits = units.map(u=> u._id);
    }

    if(!['today','tomorrow','week','custom'].includes(mode)) return res.status(400).json({ error:'Invalid mode'});
    const today = new Date(); today.setSeconds(0,0);

    // Resolve date range
    let from = startDate ? new Date(startDate) : new Date();
    if(mode==='tomorrow') { from = new Date(); from.setDate(from.getDate()+1); }
    if(mode==='today') from = new Date();
  if(startDate && isNaN(new Date(startDate).getTime())) return res.status(400).json({ error:'Invalid startDate'});
  if(endDate && isNaN(new Date(endDate).getTime())) return res.status(400).json({ error:'Invalid endDate'});
  let to;
    switch(mode){
      case 'today': to = new Date(from); break;
      case 'tomorrow': to = new Date(from); break;
      case 'week': {
        if(!startDate) return res.status(400).json({ error:'startDate required for week mode'});
        to = new Date(from); to.setDate(to.getDate()+6); break;
      }
      case 'custom': to = endDate ? new Date(endDate) : new Date(from); break;
    }
    from = startOfDay(from); to = startOfDay(to);

    const eveningHour = parseInt(eveningCutoff.split(':')[0]||'18',10);

    // Validate pricing presence
    if(['today','tomorrow'].includes(mode)) {
      if(!singleDayPricing) return res.status(400).json({ error:'singleDayPricing required for this mode'});
    } else {
      // week/custom: allow either patternPricing or manageRanges with prices
      const hasManagePrices = Array.isArray(manageRanges) && manageRanges.some(r => r?.prices && Object.keys(r.prices).length);
      if(!patternPricing && !hasManagePrices) return res.status(400).json({ error:'Provide patternPricing or manageRanges with prices' });
    }

    // Normalise management ranges (week/custom advanced overrides)
    const normManage = Array.isArray(manageRanges) ? manageRanges.map(r => ({
      fromDay: typeof r.fromDayIndex === 'number'? r.fromDayIndex : (typeof r.fromDay === 'number'? r.fromDay: null),
      toDay: typeof r.toDayIndex === 'number'? r.toDayIndex : (typeof r.toDay === 'number'? r.toDay: null),
      fromHour: typeof r.fromHour === 'number'? r.fromHour: 0,
      toHour: typeof r.toHour === 'number'? r.toHour: 24,
      prices: r.prices || r.pricing || {},
      close: !!r.close,
      tag: r.tag || r.label || null
    })).filter(r=> r.fromDay!=null && r.toDay!=null) : [];

  let skippedNoPrice = 0;
  let constructed = 0;
  const batchSize = parseInt(process.env.SLOT_INSERT_BATCH_SIZE||'500',10);
  const hardCap = parseInt(process.env.SLOT_GENERATION_HARD_CAP||'10000',10); // safety net
  let docsBuffer = [];
  let insertedCount = 0; // track across batches
  let dupCount = 0;
  let otherErrors = 0;
  for(let day=new Date(from); day<=to; day.setDate(day.getDate()+1)) {
      const dayClone = new Date(day);
      const dayType = [0,6].includes(dayClone.getDay()) ? 'weekend':'weekday';
      for(let hour=0; hour<24; hour++) {
        // minute options: 0 and 30 only if 30 in durations
        const minuteSteps = durations.includes(30)? [0,30]: [0];
        for(const minute of minuteSteps){
          for(const dur of durations){
            if(dur===30 && minute===30) { /* allowed */ }
            // ensure 30-min alignment: if duration=60 starting at :30 it's fine, 120 at :30 also fine
            const start = new Date(dayClone); start.setHours(hour, minute,0,0);
            const end = new Date(start.getTime()+ dur*60000);
            if(end.getDate()!==start.getDate()) continue; // don't cross midnight
            const band = start.getHours() >= eveningHour ? 'evening':'day';
            let price;
            if(singleDayPricing) {
              price = singleDayPricing[String(dur)];
            } else if(patternPricing) {
              price = patternPricing?.[dayType]?.[band]?.[String(dur)];
            }

            // Apply management range overrides (only for week/custom modes or if provided explicitly)
            let status = closeHours.includes(hour)? 'closed':'available';
            let appliedTag = null;
            if(normManage.length){
              const di = dayClone.getDay();
              const match = normManage.find(r => di >= r.fromDay && di <= r.toDay && hour >= r.fromHour && hour < r.toHour);
              if(match){
                appliedTag = match.tag;
                if(match.close) status = 'closed';
                const overPrice = match.prices?.[String(dur)];
                if(overPrice!=null && overPrice!=='') price = overPrice;
              }
            }

            if(price==null) { skippedNoPrice++; continue; } // skip if no price even after overrides
            // compute baseComparisonPrice
            let baseComparisonPrice;
            if(dur===60 && singleDayPricing?.['30']) baseComparisonPrice = singleDayPricing['30']*2;
            if(dur===120){
              if(singleDayPricing?.['30']) baseComparisonPrice = singleDayPricing['30']*4;
              else if(singleDayPricing?.['60']) baseComparisonPrice = singleDayPricing['60']*2;
            }
            if(!singleDayPricing && patternPricing){
              const ref30 = patternPricing?.[dayType]?.[band]?.['30'];
              const ref60 = patternPricing?.[dayType]?.[band]?.['60'];
              if(dur===60 && ref30) baseComparisonPrice = ref30*2;
              if(dur===120){
                if(ref30) baseComparisonPrice = ref30*4; else if(ref60) baseComparisonPrice = ref60*2;
              }
            }
            constructed++;
            if(constructed > hardCap){
              console.warn('generateSlots hard cap reached; stopping early', { hardCap });
              day = new Date(to.getTime()+86400000); // force outer loop exit
              break;
            }
            // Enqueue a doc for each target unit (or legacy null)
            for(const unitRef of targetUnits){
              docsBuffer.push({
                owner: owner._id,
                turf: owner.turf || null,
                unit: unitRef || undefined,
                date: startOfDay(start),
                startTime: start,
                endTime: end,
                durationMinutes: dur,
                price,
                baseComparisonPrice,
                pricingMeta: { dayType, timeBand: band, durationGroup: String(dur), managedTag: appliedTag },
                status
              });
              if(docsBuffer.length >= batchSize){
                try {
                  const inserted = await Slot.insertMany(docsBuffer, { ordered:false });
                  insertedCount += inserted.length;
                } catch(e){
                  if(e?.writeErrors){
                    e.writeErrors.forEach(we=> { if(we.code===11000) dupCount++; else otherErrors++; });
                  } else { console.error('generateSlots batch insert error', e.message); }
                }
                docsBuffer = [];
              }
            }
          }
        }
      }
    }

    // Flush remaining buffer
    if(docsBuffer.length){
      try {
        const inserted = await Slot.insertMany(docsBuffer, { ordered:false });
        insertedCount += inserted.length;
      } catch(e){
        if(e?.writeErrors){
          e.writeErrors.forEach(we=> { if(we.code===11000) dupCount++; else otherErrors++; });
        } else { console.error('generateSlots final batch error', e.message); }
      }
    }
    if(insertedCount===0){
      console.log('DEBUG generateSlots diagnostics',{ mode, durations, eveningCutoff, closeHours, singleDayPricingProvided: !!singleDayPricing, patternPricingProvided: !!patternPricing, constructed, skippedNoPrice, dupCount, otherErrors });
    }
    const ownerTotal = await Slot.countDocuments({ owner: owner._id });
    console.log('Slots generated count', insertedCount, 'range', !isNaN(from.getTime())? from.toISOString(): from, !isNaN(to.getTime())? to.toISOString(): to, 'ownerTotalAfter', ownerTotal);
    res.json({ success:true, created: insertedCount, duplicates: dupCount, skippedNoPrice, otherErrors, range:{ from: from.toISOString().slice(0,10), to: to.toISOString().slice(0,10) }, units: targetUnits.length, capped: constructed>hardCap });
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
      toDate = to? startOfDay(new Date(to)) : new Date(fromDate); toDate.setDate(toDate.getDate()+7);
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
    const { action, price, date_start, date_end, days_of_week, time_ranges, exclusions, priority } = req.body || {};
    if(action){ rule.action = action; if(action==='PRICE'){ if(price==null) return res.status(400).json({ error:'Price required'}); rule.price = price; } else { rule.price = undefined; } }
    if(date_start) rule.date_start = new Date(date_start);
    if(date_end) rule.date_end = new Date(date_end);
    if(rule.date_end < rule.date_start) return res.status(400).json({ error:'date_end before date_start'});
    if(typeof days_of_week === 'number') rule.days_of_week = days_of_week;
    if(Array.isArray(time_ranges)) rule.time_ranges = time_ranges;
    if(Array.isArray(exclusions)) rule.exclusions = exclusions.map(d=> new Date(d));
    if(priority!=null) rule.priority = priority;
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
    const dayIdx = (dt.getUTCDay()+6)%7; // convert Sun(0) -> 6, Mon(1)->0 etc if your mask uses Mon first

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

const Joi = require('joi');

const slotSchema = Joi.object({
  mode: Joi.string().valid('today', 'tomorrow', 'week', 'custom').required(),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional(),
  durations: Joi.array().items(Joi.number().valid(30, 60, 120)).default([30, 60, 120]),
  singleDayPricing: Joi.object().pattern(/^\d+$/, Joi.number().positive()).optional(),
  patternPricing: Joi.object().optional(),
  eveningCutoff: Joi.string().pattern(/^\d{1,2}:\d{2}$/).default('18:00'),
  closeHours: Joi.array().items(Joi.number().min(0).max(23)).default([]),
  manageRanges: Joi.array().items(
    Joi.object({
      fromDayIndex: Joi.number().min(0).max(6).optional(),
      toDayIndex: Joi.number().min(0).max(6).optional(),
      prices: Joi.object().pattern(/^\d+$/, Joi.number().positive()).optional(),
      close: Joi.boolean().optional(),
      tag: Joi.string().optional()
    })
  ).default([]),
  unitIds: Joi.array().items(Joi.string()).optional()
});

// Validate pricing to ensure it is a positive number
const validatePrice = (price) => {
  if (typeof price !== 'number' || price < 0) {
    throw new Error('Invalid price: must be a positive number');
  }
};

exports.generateSlots = async (req, res) => {
  try {
    const { error, value } = slotSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const validatedBody = value;

    const ownerJwt = req.user; // decode from authenticate middleware
    if(ownerJwt?.role !== 'owner') return res.status(403).json({ error:'Only owners can generate slots' });
    const owner = await Owner.findOne({ ownerId: ownerJwt?.ownerId });
      if(!owner) return res.status(403).json({ error:'Owner not found' });

      const { mode, startDate, endDate, durations = [30,60,120], singleDayPricing, patternPricing, eveningCutoff='18:00', closeHours = [], manageRanges = [], unitIds } = validatedBody;

      // Load selected units (optional). If provided, we attach unit ref to each generated slot.
      let targetUnits = [null]; // legacy path (no layout) => single bucket
      if(Array.isArray(unitIds) && unitIds.length){
        const TurfUnit = require('../models/TurfUnit');
        const units = await TurfUnit.find({ _id: { $in: unitIds }, turf: owner.turf });
        if(units.length===0) return res.status(400).json({ error:'No valid units found for this owner/turf' });
        targetUnits = units.map(u=> u._id);
      }

      if(!['today','tomorrow','week','custom'].includes(mode)) return res.status(400).json({ error:'Invalid mode'});
      const today = new Date(); today.setSeconds(0,0);

      // Resolve date range
      let from = startDate ? new Date(startDate) : new Date();
      if(mode==='tomorrow') { from = new Date(); from.setDate(from.getDate()+1); }
      if(mode==='today') from = new Date();
    if(startDate && isNaN(new Date(startDate).getTime())) return res.status(400).json({ error:'Invalid startDate'});
    if(endDate && isNaN(new Date(endDate).getTime())) return res.status(400).json({ error:'Invalid endDate'});
    let to;
      switch(mode){
        case 'today': to = new Date(from); break;
        case 'tomorrow': to = new Date(from); break;
        case 'week': {
          if(!startDate) return res.status(400).json({ error:'startDate required for week mode'});
          to = new Date(from); to.setDate(to.getDate()+6); break;
        }
        case 'custom': to = endDate ? new Date(endDate) : new Date(from); break;
      }
      from = startOfDay(from); to = startOfDay(to);

      const eveningHour = parseInt(eveningCutoff.split(':')[0]||'18',10);

      // Validate pricing presence
      if(['today','tomorrow'].includes(mode)) {
        if(!singleDayPricing) return res.status(400).json({ error:'singleDayPricing required for this mode'});
      } else {
        // week/custom: allow either patternPricing or manageRanges with prices
        const hasManagePrices = Array.isArray(manageRanges) && manageRanges.some(r => r?.prices && Object.keys(r.prices).length);
        if(!patternPricing && !hasManagePrices) return res.status(400).json({ error:'Provide patternPricing or manageRanges with prices' });
      }

      // Normalise management ranges (week/custom advanced overrides)
      const normManage = Array.isArray(manageRanges) ? manageRanges.map(r => ({
        fromDay: typeof r.fromDayIndex === 'number'? r.fromDayIndex : (typeof r.fromDay === 'number'? r.fromDay: null),
        toDay: typeof r.toDayIndex === 'number'? r.toDayIndex : (typeof r.toDay === 'number'? r.toDay: null),
        fromHour: typeof r.fromHour === 'number'? r.fromHour: 0,
        toHour: typeof r.toHour === 'number'? r.toHour: 24,
        prices: r.prices || r.pricing || {},
        close: !!r.close,
        tag: r.tag || r.label || null
      })).filter(r=> r.fromDay!=null && r.toDay!=null) : [];

    let skippedNoPrice = 0;
    let constructed = 0;
    const batchSize = parseInt(process.env.SLOT_INSERT_BATCH_SIZE||'500',10);
    const hardCap = parseInt(process.env.SLOT_GENERATION_HARD_CAP||'10000',10); // safety net
    let docsBuffer = [];
    let insertedCount = 0; // track across batches
    let dupCount = 0;
    let otherErrors = 0;
    for(let day=new Date(from); day<=to; day.setDate(day.getDate()+1)) {
        const dayClone = new Date(day);
        const dayType = [0,6].includes(dayClone.getDay()) ? 'weekend':'weekday';
        for(let hour=0; hour<24; hour++) {
          // minute options: 0 and 30 only if 30 in durations
          const minuteSteps = durations.includes(30)? [0,30]: [0];
          for(const minute of minuteSteps){
            for(const dur of durations){
              if(dur===30 && minute===30) { /* allowed */ }
              // ensure 30-min alignment: if duration=60 starting at :30 it's fine, 120 at :30 also fine
              const start = new Date(dayClone); start.setHours(hour, minute,0,0);
              const end = new Date(start.getTime()+ dur*60000);
              if(end.getDate()!==start.getDate()) continue; // don't cross midnight
              const band = start.getHours() >= eveningHour ? 'evening':'day';
              let price;
              if(singleDayPricing) {
                price = singleDayPricing[String(dur)];
              } else if(patternPricing) {
                price = patternPricing?.[dayType]?.[band]?.[String(dur)];
              }

              // Apply management range overrides (only for week/custom modes or if provided explicitly)
              let status = closeHours.includes(hour)? 'closed':'available';
              let appliedTag = null;
              if(normManage.length){
                const di = dayClone.getDay();
                const match = normManage.find(r => di >= r.fromDay && di <= r.toDay && hour >= r.fromHour && hour < r.toHour);
                if(match){
                  appliedTag = match.tag;
                  if(match.close) status = 'closed';
                  const overPrice = match.prices?.[String(dur)];
                  if(overPrice!=null && overPrice!=='') price = overPrice;
                }
              }

              if(price==null) { skippedNoPrice++; continue; } // skip if no price even after overrides
              // compute baseComparisonPrice
              let baseComparisonPrice;
              if(dur===60 && singleDayPricing?.['30']) baseComparisonPrice = singleDayPricing['30']*2;
              if(dur===120){
                if(singleDayPricing?.['30']) baseComparisonPrice = singleDayPricing['30']*4;
                else if(singleDayPricing?.['60']) baseComparisonPrice = singleDayPricing['60']*2;
              }
              if(!singleDayPricing && patternPricing){
                const ref30 = patternPricing?.[dayType]?.[band]?.['30'];
                const ref60 = patternPricing?.[dayType]?.[band]?.['60'];
                if(dur===60 && ref30) baseComparisonPrice = ref30*2;
                if(dur===120){
                  if(ref30) baseComparisonPrice = ref30*4; else if(ref60) baseComparisonPrice = ref60*2;
                }
              }
              constructed++;
              if(constructed > hardCap){
                console.warn('generateSlots hard cap reached; stopping early', { hardCap });
                day = new Date(to.getTime()+86400000); // force outer loop exit
                break;
              }
              // Enqueue a doc for each target unit (or legacy null)
              for(const unitRef of targetUnits){
                docsBuffer.push({
                  owner: owner._id,
                  turf: owner.turf || null,
                  unit: unitRef || undefined,
                  date: startOfDay(start),
                  startTime: start,
                  endTime: end,
                  durationMinutes: dur,
                  price,
                  baseComparisonPrice,
                  pricingMeta: { dayType, timeBand: band, durationGroup: String(dur), managedTag: appliedTag },
                  status
                });
                if(docsBuffer.length >= batchSize){
                  try {
                    const inserted = await Slot.insertMany(docsBuffer, { ordered:false });
                    insertedCount += inserted.length;
                  } catch(e){
                    if(e?.writeErrors){
                      e.writeErrors.forEach(we=> { if(we.code===11000) dupCount++; else otherErrors++; });
                    } else { console.error('generateSlots batch insert error', e.message); }
                  }
                  docsBuffer = [];
                }
              }
            }
          }
        }
      }

      // Flush remaining buffer
      if(docsBuffer.length){
        try {
          const inserted = await Slot.insertMany(docsBuffer, { ordered:false });
          insertedCount += inserted.length;
        } catch(e){
          if(e?.writeErrors){
            e.writeErrors.forEach(we=> { if(we.code===11000) dupCount++; else otherErrors++; });
          } else { console.error('generateSlots final batch error', e.message); }
        }
      }
      if(insertedCount===0){
        console.log('DEBUG generateSlots diagnostics',{ mode, durations, eveningCutoff, closeHours, singleDayPricingProvided: !!singleDayPricing, patternPricingProvided: !!patternPricing, constructed, skippedNoPrice, dupCount, otherErrors });
      }
      const ownerTotal = await Slot.countDocuments({ owner: owner._id });
      console.log('Slots generated count', insertedCount, 'range', !isNaN(from.getTime())? from.toISOString(): from, !isNaN(to.getTime())? to.toISOString(): to, 'ownerTotalAfter', ownerTotal);
      res.json({ success:true, created: insertedCount, duplicates: dupCount, skippedNoPrice, otherErrors, range:{ from: from.toISOString().slice(0,10), to: to.toISOString().slice(0,10) }, units: targetUnits.length, capped: constructed>hardCap });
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
      toDate = to? startOfDay(new Date(to)) : new Date(fromDate); toDate.setDate(toDate.getDate()+7);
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
    const { action, price, date_start, date_end, days_of_week, time_ranges, exclusions, priority } = req.body || {};
    if(action){ rule.action = action; if(action==='PRICE'){ if(price==null) return res.status(400).json({ error:'Price required'}); rule.price = price; } else { rule.price = undefined; } }
    if(date_start) rule.date_start = new Date(date_start);
    if(date_end) rule.date_end = new Date(date_end);
    if(rule.date_end < rule.date_start) return res.status(400).json({ error:'date_end before date_start'});
    if(typeof days_of_week === 'number') rule.days_of_week = days_of_week;
    if(Array.isArray(time_ranges)) rule.time_ranges = time_ranges;
    if(Array.isArray(exclusions)) rule.exclusions = exclusions.map(d=> new Date(d));
    if(priority!=null) rule.priority = priority;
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
    const dayIdx = (dt.getUTCDay()+6)%7; // convert Sun(0) -> 6, Mon(1)->0 etc if your mask uses Mon first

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
