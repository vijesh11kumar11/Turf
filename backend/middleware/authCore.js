// Central unified auth helper – decodes JWT once and normalizes request fields.
// It preserves legacy fields used across controllers (req.userId, req.user) while
// adding a canonical container: req.auth = { userId?, ownerId?, role, phone }.
// No behavior change intended – only consolidation and consistency.
const jwt = require('jsonwebtoken');

function extractToken(req){
  const authHeader = req.headers.authorization || req.header('Authorization');
  if(!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.split(' ')[1];
}

function decodeAndAttach(req){
  if(req.auth) return req.auth; // already processed
  const token = extractToken(req);
  if(!token) throw Object.assign(new Error('No token'), { statusCode:401 });
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch(e){
    throw Object.assign(new Error('Invalid token'), { statusCode:401 });
  }

  // Canonical container
  req.auth = { role: decoded.role, phone: decoded.phone };

  if(decoded.userId){
    req.auth.userId = decoded.userId;
    // Legacy field used by user controllers
    req.userId = decoded.userId;
  }
  if(decoded.ownerId){
    req.auth.ownerId = decoded.ownerId;
    // Legacy convenience (some code reads req.ownerId occasionally)
    req.ownerId = decoded.ownerId;
  }

  // Preserve prior pattern where some middlewares set req.user = decoded
  req.user = decoded;
  return req.auth;
}

module.exports = { decodeAndAttach };
