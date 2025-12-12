const Owner = require('../models/Owner');
const Turf = require('../models/Turf');
const TurfUnit = require('../models/TurfUnit');

// Helper to ensure owner context
async function getOwnerModel(ownerJwt){
  if(ownerJwt?.role !== 'owner') throw new Error('Owner role required');
  const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
  if(!ownerModel) throw new Error('Owner not found');
  return ownerModel;
}

// Enable advanced layout (idempotent)
exports.enableLayout = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    let turf = await Turf.findById(ownerModel.turf);
    if(!turf) {
      turf = new Turf({ turfName: ownerModel.turfName || 'My Turf', layoutEnabled: true });
      await turf.save();
      ownerModel.turf = turf._id;
      await ownerModel.save();
    }
    if(!turf.layoutEnabled){
      turf.layoutEnabled = true;
      turf.layoutVersion = (turf.layoutVersion||0)+1;
      await turf.save();
    }
    res.json({ success:true, layoutEnabled: turf.layoutEnabled, layoutVersion: turf.layoutVersion });
  } catch(e){ res.status(400).json({ error: e.message }); }
};

exports.disableLayout = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    const turf = await Turf.findById(ownerModel.turf);
    if(!turf) return res.status(404).json({ error:'Turf not found' });
    turf.layoutEnabled = false; // do not delete units, just hide feature
    await turf.save();
    res.json({ success:true, layoutEnabled: turf.layoutEnabled });
  } catch(e){ res.status(400).json({ error: e.message }); }
};

// Create a unit or bundle
exports.createUnit = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    const turf = await Turf.findById(ownerModel.turf);
    if(!turf) return res.status(404).json({ error:'Turf not found' });
    if(!turf.layoutEnabled) return res.status(400).json({ error:'Layout not enabled' });

    const { name, code, kind='UNIT', childUnits=[], bundleMultiplier, propagateDown=false, order, metadata } = req.body;
    if(!name || !code) return res.status(400).json({ error:'name and code required' });
    if(kind==='BUNDLE' && (!Array.isArray(childUnits) || childUnits.length<1)) return res.status(400).json({ error:'Bundle requires childUnits' });

    const unit = await TurfUnit.create({ turf: turf._id, name, code, kind, childUnits, bundleMultiplier, propagateDown, order, metadata });

    if(kind==='UNIT') turf.unitsCount = (turf.unitsCount||0)+1; else turf.bundlesCount = (turf.bundlesCount||0)+1;
    await turf.save();
    res.json({ success:true, unit });
  } catch(e){
    if(e.code===11000) return res.status(409).json({ error:'Duplicate code for this turf' });
    res.status(400).json({ error: e.message });
  }
};

exports.listUnits = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    let turf = await Turf.findById(ownerModel.turf);
    
    // Auto-create turf if it doesn't exist
    if(!turf) {
      turf = new Turf({ 
        turfName: ownerModel.turfName || 'My Turf',
        layoutEnabled: true // Enable layout by default for new turfs
      });
      await turf.save();
      ownerModel.turf = turf._id;
      await ownerModel.save();
    }
    
  const units = await TurfUnit.find({ turf: turf._id }).populate('sportId').sort({ kind:1, order:1, name:1 });
  
  // Don't filter by Sport.active here - let frontend sportDisplayCounts control visibility
  // This allows "Add Other Sports" to work independently from "Manage Sports"
  
  // Convert sportDisplayCounts Map to plain object
  const sportDisplayCounts = turf.sportDisplayCounts ? Object.fromEntries(turf.sportDisplayCounts) : { football: 1 };
  
  res.json({ success:true, layoutEnabled: turf.layoutEnabled !== false, revenueGoal: turf.revenueGoal||0, appliedTemplate: turf.appliedTemplate||null, sportDisplayCounts, units });
  } catch(e){ res.status(400).json({ error: e.message }); }
};

exports.updateUnit = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    const turf = await Turf.findById(ownerModel.turf);
    if(!turf) return res.status(404).json({ error:'Turf not found' });
    const { id } = req.params;
    const unit = await TurfUnit.findOne({ _id:id, turf: turf._id });
    if(!unit) return res.status(404).json({ error:'Unit not found' });
  const { name, code, childUnits, bundleMultiplier, propagateDown, active, order, metadata } = req.body || {};
    if(name) unit.name = name;
    if(code) unit.code = code;
    if(Array.isArray(childUnits) && unit.kind==='BUNDLE') unit.childUnits = childUnits;
    if(bundleMultiplier!=null) unit.bundleMultiplier = bundleMultiplier;
    if(typeof propagateDown === 'boolean') unit.propagateDown = propagateDown;
    if(typeof active === 'boolean') unit.active = active;
    if(order!=null) unit.order = order;
    if(metadata && typeof metadata === 'object'){
      // Merge instead of replace to preserve existing metadata fields
      unit.metadata = Object.assign({}, unit.metadata||{}, metadata);
    }
    await unit.save();
    res.json({ success:true, unit });
  } catch(e){
    if(e.code===11000) return res.status(409).json({ error:'Duplicate code for this turf' });
    res.status(400).json({ error: e.message });
  }
};

exports.deleteUnit = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    const turf = await Turf.findById(ownerModel.turf);
    if(!turf) return res.status(404).json({ error:'Turf not found' });
    const { id } = req.params;
    const unit = await TurfUnit.findOne({ _id:id, turf: turf._id });
    if(!unit) return res.status(404).json({ error:'Unit not found' });

    // Basic safety: prevent deletion if referenced by bundle children
    const referencing = await TurfUnit.countDocuments({ turf: turf._id, childUnits: unit._id });
    if(referencing>0) return res.status(400).json({ error:'Cannot delete: referenced by bundles' });

    await unit.deleteOne();
    if(unit.kind==='UNIT') turf.unitsCount = Math.max(0, (turf.unitsCount||1)-1); else turf.bundlesCount = Math.max(0, (turf.bundlesCount||1)-1);
    await turf.save();
    res.json({ success:true, deleted: id });
  } catch(e){ res.status(400).json({ error: e.message }); }
};

// Provision predefined sport layout + base pricing scaffold
exports.applySportTemplate = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    let turf = await Turf.findById(ownerModel.turf);
    if(!turf) {
      turf = new Turf({ turfName: ownerModel.turfName || 'My Turf', layoutEnabled: true });
      await turf.save();
      ownerModel.turf = turf._id;
      await ownerModel.save();
    }
    if(!turf.layoutEnabled) return res.status(400).json({ error:'Enable layout first' });
    const { sport } = req.body || {};
    const allowed = ['football','cricket_nets','badminton'];
    if(!allowed.includes(sport)) return res.status(400).json({ error:'Unsupported sport template' });
    // If already applied same template, short-circuit with friendly notice and pricing preset
    if(turf.appliedTemplate === sport){
      const pricingPreset = (sport==='football') ? {
        singleDay:{ '60': 1200, '90': 1700, '120': 2200 },
        pattern:{ weekday:{ day:{'60':'1100','120':'2000'}, evening:{'60':'1300','120':'2300'} }, weekend:{ day:{'60':'1300','120':'2300'}, evening:{'60':'1500','120':'2600'} } },
        bundleDiscount: 0.9
      } : (sport==='cricket_nets') ? {
        singleDay:{ '60': 400 },
        pattern:{ weekday:{ day:{'60':'350'}, evening:{'60':'400'} }, weekend:{ day:{'60':'400'}, evening:{'60':'450'} } },
        bundleDiscount: 0.85
      } : {
        singleDay:{ '60': 300 },
        pattern:{ weekday:{ day:{'60':'280'}, evening:{'60':'320'} }, weekend:{ day:{'60':'320'}, evening:{'60':'360'} } },
        bundleDiscount: 0.85
      };
      return res.json({ success:true, alreadyApplied:true, template: sport, created:[], pricingPreset, message:'Template already applied previously' });
    }
    // Avoid duplicating if already provisioned (simple heuristic: codes exist)
    const existing = await TurfUnit.find({ turf: turf._id });
    const haveCode = (code)=> existing.some(u=> u.code === code);
    const created = [];
    const makeUnit = async (data)=> { if(haveCode(data.code)) return null; const u = await TurfUnit.create({ turf: turf._id, ...data }); created.push(u); return u; };
    if(sport==='football'){
      // Default now: create a single full turf unit; halves appear only after dynamic split
      await makeUnit({ name:'Turf', code:'TURF_MAIN', kind:'UNIT', metadata:{ sport:'football', defaultSingle:true } });
    } else if(sport==='cricket_nets'){
      const nets=[]; for(let i=1;i<=4;i++){ const u = await makeUnit({ name:`Net ${i}`, code:`NET_${i}`, kind:'UNIT', metadata:{ sport:'cricket' } }); if(u) nets.push(u); }
      if(nets.length===4) await makeUnit({ name:'All Nets', code:'ALL_NETS', kind:'BUNDLE', childUnits:nets.map(n=> n._id), bundleMultiplier:1, metadata:{ sport:'cricket' } });
    } else if(sport==='badminton'){
      const courts=[]; for(let i=1;i<=4;i++){ const u = await makeUnit({ name:`Court ${i}`, code:`COURT_${i}`, kind:'UNIT', metadata:{ sport:'badminton' } }); if(u) courts.push(u); }
      if(courts.length===4) await makeUnit({ name:'All Courts', code:'ALL_COURTS', kind:'BUNDLE', childUnits:courts.map(c=> c._id), bundleMultiplier:1, metadata:{ sport:'badminton' } });
    }
    // Base pricing scaffold suggestion (returned; not persisted as rules automatically)
    const pricingPreset = (sport==='football') ? {
      singleDay:{ '60': 1200, '90': 1700, '120': 2200 },
      pattern:{ weekday:{ day:{'60':'1100','120':'2000'}, evening:{'60':'1300','120':'2300'} }, weekend:{ day:{'60':'1300','120':'2300'}, evening:{'60':'1500','120':'2600'} } },
      bundleDiscount: 0.9
    } : (sport==='cricket_nets') ? {
      singleDay:{ '60': 400 },
      pattern:{ weekday:{ day:{'60':'350'}, evening:{'60':'400'} }, weekend:{ day:{'60':'400'}, evening:{'60':'450'} } },
      bundleDiscount: 0.85
    } : {
      singleDay:{ '60': 300 },
      pattern:{ weekday:{ day:{'60':'280'}, evening:{'60':'320'} }, weekend:{ day:{'60':'320'}, evening:{'60':'360'} } },
      bundleDiscount: 0.85
    };
  turf.appliedTemplate = sport; // persist choice
  await turf.save();
  res.json({ success:true, created: created.map(u=> ({ id:u._id, code:u.code })), pricingPreset, template: sport, alreadyApplied:false });
  } catch(e){ res.status(400).json({ error: e.message }); }
};

// Dynamically (idempotently) create or reactivate football halves + full bundle
// POST /owner/layout/football/split
exports.splitFootball = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    let turf = await Turf.findById(ownerModel.turf);
    if(!turf) {
      turf = new Turf({ turfName: ownerModel.turfName || 'My Turf', layoutEnabled: true });
      await turf.save();
      ownerModel.turf = turf._id;
      await ownerModel.save();
    }
    if(!turf.layoutEnabled) return res.status(400).json({ error:'Enable layout first' });

    // Fetch existing relevant units
  const existing = await TurfUnit.find({ turf: turf._id, $or:[{ code:'HALF_A' },{ code:'HALF_B' },{ code:'FULL' },{ code:'TURF_MAIN' }] });
    const byCode = Object.fromEntries(existing.map(u=> [u.code, u]));
    const created = [];
  // If single main turf exists, deactivate it (we switch to halves model)
  if(byCode['TURF_MAIN'] && byCode['TURF_MAIN'].active !== false){ byCode['TURF_MAIN'].active = false; }
    // Create halves if missing
    if(!byCode['HALF_A']){
      byCode['HALF_A'] = await TurfUnit.create({ turf: turf._id, name:'Half A', code:'HALF_A', kind:'UNIT', metadata:{ sport:'football', dynamic:true } });
      created.push(byCode['HALF_A']);
    }
    if(!byCode['HALF_B']){
      byCode['HALF_B'] = await TurfUnit.create({ turf: turf._id, name:'Half B', code:'HALF_B', kind:'UNIT', metadata:{ sport:'football', dynamic:true } });
      created.push(byCode['HALF_B']);
    }
    // Reactivate if previously deactivated
    ['HALF_A','HALF_B'].forEach(c=> { if(byCode[c] && byCode[c].active === false){ byCode[c].active = true; } });

    // Create or update bundle
    if(!byCode['FULL']){
      byCode['FULL'] = await TurfUnit.create({ turf: turf._id, name:'Full Court', code:'FULL', kind:'BUNDLE', childUnits:[byCode['HALF_A']._id, byCode['HALF_B']._id], bundleMultiplier:1, metadata:{ sport:'football', dynamic:true } });
      created.push(byCode['FULL']);
    } else {
      // Ensure child linkage & active
      byCode['FULL'].childUnits = [byCode['HALF_A']._id, byCode['HALF_B']._id];
      byCode['FULL'].active = true;
    }

    // Persist any modified existing docs
    await Promise.all(Object.values(byCode).map(u=> u.isModified() ? u.save() : null));

    res.json({ success:true, mode:'split', created: created.map(u=> ({ id:u._id, code:u.code })), units: Object.values(byCode).map(u=> ({ id:u._id, code:u.code, active:u.active, kind:u.kind })) });
  } catch(e){ res.status(400).json({ error: e.message }); }
};

// Collapse football layout back to single mode by deactivating halves + bundle
// POST /owner/layout/football/merge
// We do NOT delete units to preserve historical references; they are just marked inactive.
exports.mergeFootball = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    let turf = await Turf.findById(ownerModel.turf);
    if(!turf) {
      turf = new Turf({ turfName: ownerModel.turfName || 'My Turf', layoutEnabled: true });
      await turf.save();
      ownerModel.turf = turf._id;
      await ownerModel.save();
    }
    if(!turf.layoutEnabled) return res.status(400).json({ error:'Enable layout first' });
    const units = await TurfUnit.find({ turf: turf._id, code: { $in:['HALF_A','HALF_B','FULL','TURF_MAIN'] } });
    const halves = units.filter(u=> ['HALF_A','HALF_B','FULL'].includes(u.code));
    const single = units.find(u=> u.code==='TURF_MAIN');
    if(halves.length===0 && single){
      // Already in single mode
      if(single.active === false){ single.active = true; await single.save(); }
      return res.json({ success:true, mode:'single', message:'Already single turf active' });
    }

    // Ensure single unit exists
    let singleUnit = single;
    if(!singleUnit){
      singleUnit = await TurfUnit.create({ turf: turf._id, name:'Turf', code:'TURF_MAIN', kind:'UNIT', metadata:{ sport:'football', defaultSingle:true } });
    } else {
      singleUnit.active = true;
    }

    // Deactivate halves + bundle
    halves.forEach(u=> { u.active = false; });
    await Promise.all([...halves.map(u=> u.save()), singleUnit.save()]);
    res.json({ success:true, mode:'single', deactivated: halves.map(u=> ({ id:u._id, code:u.code })), activated: { id: singleUnit._id, code: singleUnit.code } });
  } catch(e){ res.status(400).json({ error: e.message }); }
};

// Save sport display counts (which sports are added and their quantities)
// POST /owner/layout/sport-counts
exports.saveSportDisplayCounts = async (req,res)=> {
  try {
    const ownerModel = await getOwnerModel(req.user);
    let turf = await Turf.findById(ownerModel.turf);
    
    // Auto-create turf if it doesn't exist
    if(!turf) {
      turf = new Turf({ 
        turfName: ownerModel.turfName || 'My Turf',
        layoutEnabled: true
      });
      await turf.save();
      ownerModel.turf = turf._id;
      await ownerModel.save();
    }
    
    const { sportDisplayCounts } = req.body;
    if(!sportDisplayCounts || typeof sportDisplayCounts !== 'object') {
      return res.status(400).json({ error: 'sportDisplayCounts object required' });
    }
    
    // Convert plain object to Map for storage
    turf.sportDisplayCounts = new Map(Object.entries(sportDisplayCounts));
    await turf.save();
    
    res.json({ success: true, sportDisplayCounts: Object.fromEntries(turf.sportDisplayCounts) });
  } catch(e){ res.status(400).json({ error: e.message }); }
};
