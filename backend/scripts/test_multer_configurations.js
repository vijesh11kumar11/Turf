const multerUtils = require('../utils/multerUtils');
const path = require('path');
const fs = require('fs');

const testUpload = (uploadInstance, testFilePath, fieldName) => {
  const req = {
    file: {
      fieldname: fieldName,
      originalname: path.basename(testFilePath),
      mimetype: 'image/jpeg',
    },
  };

  const res = {};
  const cb = (err, success) => {
    if (err) {
      console.error(`Test failed for ${fieldName}:`, err.message);
    } else {
      console.log(`Test passed for ${fieldName}`);
    }
  };

  uploadInstance.fileFilter(req, req.file, cb);
};

const runTests = () => {
  const testFilePath = path.join(__dirname, '../uploads/test-image.jpg');

  // Create a dummy test file
  fs.writeFileSync(testFilePath, 'dummy content');

  const storage = multerUtils.createStorage();
  const imageUpload = multerUtils.createUpload(storage, multerUtils.imageFilter, { fileSize: 2 * 1024 * 1024 });

  console.log('Running tests for image upload...');
  testUpload(imageUpload, testFilePath, 'testImage');

  // Clean up
  fs.unlinkSync(testFilePath);
};

runTests();
