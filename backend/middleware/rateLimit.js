// Simple in-memory rate limiter per IP and key.
// NOTE: For production, move to Redis or another external store.

const windows = {};

function rateLimit({ key, windowMs, max, blockDurationMs = 0 }) {
  return (req, res, next) => {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const bucketKey = `${key}:${ip}`;
    const now = Date.now();
    let bucket = windows[bucketKey];
    if (!bucket) {
      bucket = windows[bucketKey] = { count: 0, start: now, blockedUntil: 0 };
    }

    if (bucket.blockedUntil && now < bucket.blockedUntil) {
      const retryAfterSec = Math.ceil((bucket.blockedUntil - now) / 1000);
      return res.status(429).json({ error: 'Too many requests. Try later.', retryAfter: retryAfterSec });
    }

    if (now - bucket.start > windowMs) {
      bucket.start = now;
      bucket.count = 0;
    }

    bucket.count += 1;
    if (bucket.count > max) {
      if (blockDurationMs) bucket.blockedUntil = now + blockDurationMs;
      return res.status(429).json({ error: 'Rate limit exceeded' });
    }

    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - bucket.count));
    res.setHeader('X-RateLimit-Reset', bucket.start + windowMs);
    next();
  };
}

module.exports = { rateLimit };
