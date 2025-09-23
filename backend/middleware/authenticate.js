// General authenticate middleware originally used mainly for owner routes.
// Now delegates to unified core and allows any role (owner/user) – existing
// controllers still inspect req.user.role or req.userId.
const { decodeAndAttach } = require('./authCore');

module.exports = (req, res, next) => {
  try {
    decodeAndAttach(req); // side-effects attach legacy + req.auth
    next();
  } catch(e){
    return res.status(e.statusCode||401).json({ error: e.message });
  }
};

