require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const UserPost = require('../models/UserPost');

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to database');

    // Create a test user
    const testUser = await User.create({
      userId: 'test-user-123',
      username: 'testuser',
      email: 'testuser@example.com',
      password: 'password123',
      phone: `1234567890-${Date.now()}`, // Use unique phone number
    });

    // Create a test post
    const testPost = await UserPost.create({
      user: testUser._id,
      imageUrl: '/uploads/test-image.jpg',
      caption: 'Test caption',
      isActive: true,
    });

    console.log('Test post created:', testPost);

    // Soft delete the post
    testPost.isActive = false;
    await testPost.save();

    console.log('Test post soft deleted');

    // Verify soft delete
    const fetchedPost = await UserPost.findById(testPost._id);
    if (fetchedPost.isActive === false) {
      console.log('Soft delete verified successfully');
    } else {
      console.error('Soft delete verification failed');
    }

    // Cleanup
    await UserPost.deleteOne({ _id: testPost._id });
    await User.deleteOne({ _id: testUser._id });

    console.log('Test data cleaned up');
    await mongoose.disconnect();
  } catch (error) {
    console.error('Test failed:', error);
    process.exit(1);
  }
})();
