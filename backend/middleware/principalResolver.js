// Resolves the authenticated entity (user or owner) into a canonical principal
// object using MongoDB _id while remaining backward compatible.
// Requires authCore (decodeAndAttach) to have already populated req.auth.
// Attaches: req.principal = { type: 'user'|'owner', id: ObjectId, customId, doc }
// Also mirrors id to req.principalId for convenience. Does not modify existing
// req.userId / req.ownerId / req.auth fields.
// Add detailed logging to debug principal resolution
const User = require('../models/User');
const Owner = require('../models/Owner');
const { Types } = require('mongoose'); // Import Mongoose to validate ObjectId

module.exports = async function principalResolver(req, res, next) {
  try {
    if (req.principal) return next(); // already resolved

    if (!req.auth) {
      console.error('principalResolver: req.auth is not initialized');
      return res.status(401).json({ error: 'Auth not initialized before principal resolution' });
    }

  if(process.env.NODE_ENV !== 'test') console.log('principalResolver: req.auth', req.auth);

    let principal = null;
    if (req.auth.userId) {
  if(process.env.NODE_ENV !== 'test') console.log('principalResolver: Resolving user with userId', req.auth.userId);
      if (Types.ObjectId.isValid(req.auth.userId)) {
        principal = await User.findById(req.auth.userId);
      } else {
        principal = await User.findOne({ userId: req.auth.userId });
      }
      if (!principal) {
  console.error('principalResolver: User not found for userId', req.auth.userId);
        return res.status(401).json({ error: 'User not found for token userId' });
      }
      req.principal = {
        type: 'user',
        id: principal._id,
        customId: principal.userId,
        doc: principal
      };
    } else if (req.auth.ownerId) {
      console.log('principalResolver: Resolving owner with ownerId', req.auth.ownerId);
      if (Types.ObjectId.isValid(req.auth.ownerId)) {
        principal = await Owner.findById(req.auth.ownerId);
      } else {
        principal = await Owner.findOne({ ownerId: req.auth.ownerId });
      }
      if (!principal) {
        console.error('principalResolver: Owner not found for ownerId', req.auth.ownerId);
        return res.status(401).json({ error: 'Owner not found for token ownerId' });
      }
      req.principal = {
        type: 'owner',
        id: principal._id,
        customId: principal.ownerId,
        doc: principal
      };
    } else {
      console.error('principalResolver: Unsupported token payload (no userId/ownerId)', req.auth);
      return res.status(401).json({ error: 'Unsupported token payload (no userId/ownerId)' });
    }

  if(process.env.NODE_ENV !== 'test') console.log('principalResolver: Resolved principal', req.principal);
    req.principalId = req.principal.id; // convenience
    next();
  } catch (err) {
    console.error('principalResolver error', err);
    return res.status(500).json({ error: 'Failed to resolve principal' });
  }
};
