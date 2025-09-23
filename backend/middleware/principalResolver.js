// Resolves the authenticated entity (user or owner) into a canonical principal
// object using MongoDB _id while remaining backward compatible.
// Requires authCore (decodeAndAttach) to have already populated req.auth.
// Attaches: req.principal = { type: 'user'|'owner', id: ObjectId, customId, doc }
// Also mirrors id to req.principalId for convenience. Does not modify existing
// req.userId / req.ownerId / req.auth fields.
const User = require('../models/User');
const Owner = require('../models/Owner');

module.exports = async function principalResolver(req, res, next){
  try {
    if(req.principal) return next(); // already resolved
    if(!req.auth){
      return res.status(401).json({ error: 'Auth not initialized before principal resolution' });
    }

    let principal = null;
    if(req.auth.userId){
      // Look up User by custom userId first, fallback to direct ObjectId if token accidentally carried one.
      principal = await User.findOne({ userId: req.auth.userId }) || await User.findById(req.auth.userId);
      if(!principal){
        return res.status(401).json({ error: 'User not found for token userId' });
      }
      req.principal = {
        type: 'user',
        id: principal._id,
        customId: principal.userId,
        doc: principal
      };
    } else if(req.auth.ownerId){
      principal = await Owner.findOne({ ownerId: req.auth.ownerId }) || await Owner.findById(req.auth.ownerId);
      if(!principal){
        return res.status(401).json({ error: 'Owner not found for token ownerId' });
      }
      req.principal = {
        type: 'owner',
        id: principal._id,
        customId: principal.ownerId,
        doc: principal
      };
    } else {
      return res.status(401).json({ error: 'Unsupported token payload (no userId/ownerId)' });
    }

    req.principalId = req.principal.id; // convenience
    next();
  } catch(err){
    console.error('principalResolver error', err);
    return res.status(500).json({ error: 'Failed to resolve principal' });
  }
};
