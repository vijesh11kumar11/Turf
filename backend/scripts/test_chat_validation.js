const mongoose = require('mongoose');
const Chat = require('../models/Chat');

const runTests = async () => {
  try {
    console.log('Testing Chat participant validation...');

    // Test case: Valid participant count
    const validChat = new Chat({
      participants: [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()],
      messages: [],
    });
    await validChat.validate();
    console.log('✅ Passed: Valid participant count');

    // Test case: Invalid participant count
    const invalidChat = new Chat({
      participants: [new mongoose.Types.ObjectId()],
      messages: [],
    });
    try {
      await invalidChat.validate();
    } catch (err) {
      console.log('✅ Passed: Invalid participant count -', err.message);
    }

    console.log('All tests completed.');
  } catch (err) {
    console.error('❌ Test failed:', err);
  } finally {
    mongoose.connection.close();
  }
};

mongoose.connect('mongodb://localhost:27017/football-turf-test', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
}).then(() => {
  console.log('Connected to test database.');
  runTests();
}).catch(err => {
  console.error('Database connection error:', err);
});
