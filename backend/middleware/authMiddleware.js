// Legacy alternative verifyToken; now simply delegates to unified helper.
const { decodeAndAttach } = require('./authCore');

exports.verifyToken = (req, res, next) => {
  try {
    decodeAndAttach(req); // sets req.user etc.
    next();
  } catch(e){
    return res.status(e.statusCode||401).json({ error: e.message });
  }
};

