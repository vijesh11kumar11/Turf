const axios = require('axios');
const mongoose = require('mongoose');

(async () => {
  try {
    const ownerId = '68d4387b5df8a5cb0c16ecad'; // Test Owner ID
    const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJ0ZXN0VXNlcklkIiwidXNlcm5hbWUiOiJ0ZXN0VXNlciIsInJvbGUiOiJ1c2VyIiwiaWF0IjoxNzU4NzM5MDY4LCJleHAiOjE3NTg3NDI2Njh9.A-mUmS2vR0J0yRtV9VcsMOZqfqeiUrO49nkdJDLd5rA'; // Updated token with userId and role

    console.log('Request Headers:', {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });

    const response = await axios.post(
      `http://localhost:5000/follow/${ownerId}/follow`,
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );

    console.log('Follow Response:', response.data);
  } catch (error) {
    console.error('Error during follow test:', error.response?.data || error.message, error.response?.status);
  } finally {
    mongoose.connection.close();
  }
})();
