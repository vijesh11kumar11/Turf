const jwt = require('jsonwebtoken');

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6InRlc3RVc2VySWQiLCJ1c2VybmFtZSI6InRlc3RVc2VyIiwiIWF0IjoxNzU4NzM5MDI0LCJleHAiOjE3NTg3NDI2MjR9.gtq4ksVwK2CFS0YqSidIa1WUkC7cm0NZ8gfsWbcX2Y0';

try {
  const decoded = jwt.decode(token);
  console.log('Decoded Token Payload:', decoded);
} catch (error) {
  console.error('Error decoding token:', error.message);
}
