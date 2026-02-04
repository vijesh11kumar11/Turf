const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
const cron = require('node-cron');
const { runNotificationCleanup } = require('./jobs/notificationCleanup');
const { runSlotArchival } = require('./jobs/slotArchival');
const { decodeAndAttach } = require('./middleware/authCore'); // Import decodeAndAttach
const logger = require('./utils/logger');

dotenv.config();

console.log("🔥🔥 BACKEND BUILD:", new Date().toISOString(), "🔥🔥");
console.log("DB NAME:", process.env.MONGODB_URI);
const app = express(); 
// Fail fast if JWT secret absent
if(!process.env.JWT_SECRET){
  console.error('FATAL: JWT_SECRET not set in environment');
  process.exit(1);
}
const PORT = process.env.PORT || 5000;

// Prevent duplicate mongoose.connect calls when server.js is required multiple times in Jest
// (Non-destructive: original connect block retained below; we just short-circuit if already connected)
// Always export app early for supertest (non-destructive). Connection logic below ensures single connect.
module.exports = app;

// CORS configuration for file uploads
app.use(cors({
  origin: [
    'http://localhost:19006', 
    'http://localhost:3000', 
    'http://localhost:8081', 
    'http://localhost:8082',
    'http://10.157.178.60:19006', // Add IP-based origins for mobile development
    'http://10.157.178.60:3000',
    'http://10.157.178.60:8081',
    'http://10.157.178.60:8082'
  ],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));


app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files
// Secure static file serving for uploads: whitelist extensions (images, pdf)
app.use('/uploads', (req, res, next) => {
  const allowed = ['.png','.jpg','.jpeg','.gif','.webp','.mp4','.mov','.mkv','.avi'];
  const ext = path.extname(req.path).toLowerCase();
  if(!allowed.includes(ext)){
    return res.status(403).json({ error: 'Forbidden file type' });
  }
  next();
}, express.static(path.join(__dirname, 'uploads')));

// Logging middleware
app.use((req, res, next) => {
  if (req.path.includes('category-prices')) {
    console.log('🔥🔥🔥 CATEGORY PRICES REQUEST INCOMING! 🔥🔥🔥');
    console.log('Path:', req.path);
    console.log('Query:', req.query);
  }
  logger.info(`${req.method} ${req.path}`, req.body);
  next();
});

// Routes
app.use('/auth', require('./routes/auth'));

// Principal resolution helper: applied lazily inside routes that need it.
// (We keep route-level usage instead of global to avoid overhead on public auth routes.)
const principalResolver = require('./middleware/principalResolver');

// Wrap a route module so that any request with Authorization header gets principal resolved.
function withPrincipal(router){
  return (req,res,next)=>{
    const authHeader = req.headers.authorization || req.header('Authorization');
    if(authHeader && authHeader.startsWith('Bearer ')){
      try { decodeAndAttach(req); } catch(e){ /* ignore here; route may still reject later */ }
    }
    // Only resolve principal if auth successfully decoded
    if(req.auth){
      return principalResolver(req,res, ()=> router(req,res,next));
    }
    return router(req,res,next);
  };
}

app.use('/user', withPrincipal(require('./routes/user'))); // includes userpost routes
app.use('/owner', withPrincipal(require('./routes/owner')));
app.use('/turf', withPrincipal(require('./routes/turf')));
app.use('/community', withPrincipal(require('./routes/community')));

const chatRoutes = require('./routes/ownerChat');
app.use('/chat', withPrincipal(chatRoutes)); // mounted as /chat/:ownerId/...

const followRoutes = require('./routes/follow');
app.use('/follow', withPrincipal(followRoutes)); // mounted as /follow/:ownerId/follow

const bookingPolicyRoutes = require('./routes/bookingPolicy');
app.use('/booking', withPrincipal(bookingPolicyRoutes));

// Health
app.get('/health', (_, res) => res.json({ status: 'OK' }));

// Wrapped in a guard so it only runs first time
if (mongoose.connection.readyState === 0) {
  mongoose.connect(process.env.MONGODB_URI)
    .then(() => {
      logger.info('✅ DB Connected');
      if (require.main === module) {
        app.listen(PORT, () => {
          logger.info(`Server running on port ${PORT}`);
        });
      }
      // Schedule notification cleanup daily at 02:30 server time (skipped in tests via DISABLE_JOBS=1)
      if (!process.env.DISABLE_JOBS) {
        cron.schedule('30 2 * * *', () => {
          logger.info('[Cron] Running notification cleanup job');
          runNotificationCleanup();
        });
        logger.info('Cron job scheduled: Notification cleanup @ 02:30 daily');
        
        // Schedule slot archival daily at 00:05 (5 minutes after midnight)
        cron.schedule('5 0 * * *', async () => {
          logger.info('[Cron] Running slot archival job');
          try {
            await runSlotArchival();
          } catch (error) {
            logger.error('[Cron] Slot archival job failed:', error);
          }
        });
        logger.info('Cron job scheduled: Slot archival @ 00:05 daily');
      }
      // app already exported above
    })
    .catch((err) => {
      logger.error('Error connecting to database:', err);
      process.exit(1);
    });
}
