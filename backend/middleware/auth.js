const jwt = require('jsonwebtoken');

exports.verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;

  console.log('Auth middleware - authHeader:', authHeader);

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    console.log('Auth middleware - No valid auth header');
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const token = authHeader.split(' ')[1];
  console.log('Auth middleware - token:', token ? 'present' : 'missing');

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log('Auth middleware - decoded:', decoded);
    req.userId = decoded.userId; // Extract userId from JWT payload
    console.log('Auth middleware - setting req.userId:', req.userId);
    next();
  } catch (err) {
    console.log('Auth middleware - JWT verify error:', err.message);
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Owner auth verification middleware
exports.verifyOwnerToken = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};
