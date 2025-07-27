
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;

// CORS configuration for file uploads
app.use(cors({
  origin: ['http://localhost:19006', 'http://localhost:3000', 'http://localhost:8081', 'http://localhost:8082'], // ✅ Added 8082
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'], // ✅ Added PATCH
  allowedHeaders: ['Content-Type', 'Authorization']
}));


app.use(express.json());
app.use(express.urlencoded({ extended: true }));
const turfRoutes = require('./routes/turf');
app.use('/turf', turfRoutes);
// Serve static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Logging middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`, req.body);
  next();
});

// Routes
app.use('/auth', require('./routes/auth'));
app.use('/user', require('./routes/user')); // ✅ Use user.js instead of userRoutes.js (includes userpost routes)
app.use('/owner', require('./routes/owner'));
app.use('/turf', require('./routes/turf'));

const followRoutes = require('./routes/follow');
app.use('/follow', followRoutes); // mounted as /follow/:ownerId/follow

// Health
app.get('/health', (_, res) => res.json({ status: 'OK' }));

mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('✅ DB Connected');
    app.listen(PORT, () => console.log(`🚀 Server on port ${PORT}`));
  })
  .catch((err) => {
    console.error('❌ Mongo Error:', err.message);
    process.exit(1);
  });
