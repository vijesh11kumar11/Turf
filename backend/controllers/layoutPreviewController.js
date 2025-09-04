const Owner = require('../models/Owner');
const Turf = require('../models/Turf');
const TurfUnit = require('../models/TurfUnit');
const Slot = require('../models/Slot');

async function getOwner(ownerJwt){
  if(ownerJwt?.role !== 'owner') throw new Error('Owner role required');
  const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
  if(!ownerModel) throw new Error('Owner model not found');
  return ownerModel;
}

// Simple hierarchy + counts preview
exports.preview = async (req,res)=> {
  try {
    const owner = await getOwner(req.user);
    const turf = await Turf.findById(owner.turf);
    if(!turf) return res.status(404).json({ error:'Turf not found' });
    const units = await TurfUnit.find({ turf: turf._id }).lean();
    const unitIds = units.map(u=> u._id);
    const counts = await Slot.aggregate([
      { $match: { owner: owner._id, unit: { $in: unitIds } } },
      { $group: { _id: '$unit', count: { $sum:1 } } }
    ]);
    const countMap = counts.reduce((m,c)=> (m[c._id.toString()] = c.count, m), {});
    const enriched = units.map(u=> ({ ...u, slotCount: countMap[u._id.toString()]||0 }));
    res.json({ success:true, layoutEnabled: turf.layoutEnabled, units: enriched });
  } catch(e){ res.status(400).json({ error: e.message }); }
};
