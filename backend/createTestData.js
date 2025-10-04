const mongoose = require('mongoose');
const Owner = require('./models/Owner');
const User = require('./models/User');
const dotenv = require('dotenv');

dotenv.config();

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    // Create a test owner
    const testOwner = new Owner({
      username: 'testOwner',
      ownerId: 'uniqueTestOwner123', // Updated ownerId to avoid duplication
      password: 'testPassword',
      email: 'testOwner@example.com',
      phone: '1112223333', // Updated phone number to avoid duplication
      notifications: [],
    });
    await testOwner.save();

    // Create a test follower
    const testFollower = new User({
      username: 'testFollower',
      userId: 'testFollower123',
      password: 'testPassword',
      email: 'testFollower@example.com',
      phone: '0987654321',
      following: [],
    });
    await testFollower.save();

    console.log('Test data created:', {
      ownerId: testOwner._id,
      followerId: testFollower._id,
    });

    mongoose.connection.close();
  } catch (error) {
    console.error('Error creating test data:', error);
    mongoose.connection.close();
  }
})();
