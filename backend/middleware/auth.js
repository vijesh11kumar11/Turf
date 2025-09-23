const { decodeAndAttach } = require('./authCore');

// User token verification (legacy name kept). Ensures role === 'user'.
exports.verifyToken = (req, res, next) => {
  try {
    const auth = decodeAndAttach(req);
    if(auth.role !== 'user' || !auth.userId){
      return res.status(403).json({ error: 'Forbidden' });
    }
    // Legacy field already set by core: req.userId
    return next();
  } catch(e){
    return res.status(e.statusCode||401).json({ error: e.message });
  }
};

// Owner auth verification middleware (legacy). Ensures role === 'owner'.
exports.verifyOwnerToken = (req, res, next) => {
  try {
    const auth = decodeAndAttach(req);
    if(auth.role !== 'owner' || !auth.ownerId){
      return res.status(403).json({ error: 'Forbidden' });
    }
    return next();
  } catch(e){
    return res.status(e.statusCode||401).json({ error: e.message });
  }
};

