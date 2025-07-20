// const express = require('express');
// const cors = require('cors');
// const mongoose = require('mongoose');
// require('dotenv').config();

// const app = express();
// const PORT = process.env.PORT || 5000;

// // Middleware
// app.use(cors());
// app.use(express.json());
// const authRoutes = require('./routes/auth');
// app.use('/auth', authRoutes);

// // Health Route Only
// app.get('/health', (req, res) => {
//   res.json({ 
//     status: 'OK', 
//     timestamp: new Date().toISOString(),
//     uptime: process.uptime()
//   });
// });

// // Connect to MongoDB
// mongoose.connect(process.env.MONGODB_URI)
//   .then(() => {
//     console.log('✅ Successfully connected to MongoDB');
//     // Start server only after DB connection
//     app.listen(PORT, () => {
//       console.log(`🚀 Football Turf Booking Server is running on port ${PORT}`);
//     });

//   })


  
//   .catch((err) => {
//     console.error('❌ MongoDB connection error:', err.message);
//     process.exit(1);
//   });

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
  origin: ['http://localhost:19006', 'http://localhost:3000', 'http://localhost:8081'],
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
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

const followRoutes = require('./routes/follow');
app.use('/follow', followRoutes); // mounted as /follow/:ownerId/follow
// Routes
app.use('/auth', require('./routes/auth'));
app.use('/owner', require('./routes/owner'));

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
