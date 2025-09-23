const multer = require('multer');
const express = require('express');
const app = express();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});

const upload = multer({ storage });

app.post('/upload', upload.single('testFile'), (req, res) => {
  res.send('File uploaded successfully');
});

app.listen(3001, () => console.log('Test server running on port 3001'));
