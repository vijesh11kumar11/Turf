const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');
const { Types } = require('mongoose'); // Import Mongoose to generate ObjectId

dotenv.config();

const payload = {
  userId: Types.ObjectId().toString(), // Generate a valid ObjectId
  username: 'testUser',
  role: 'user',
};

const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });

console.log('Generated Token:', token);
