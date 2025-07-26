const multer = require('multer');
const path = require('path');
const fs = require('fs');

const UPLOAD_DIR = path.join(__dirname, '../uploads');

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Sanitize and generate unique filename
const generateFilename = (fieldname, originalname) => {
  const ext = path.extname(originalname);
  const base = path.basename(originalname, ext).replace(/\s+/g, '_').replace(/[^\w\-]/g, '');
  return `${fieldname}-${base}-${Date.now()}${ext}`;
};

// Set up multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, generateFilename(file.fieldname, file.originalname)),
});

// Accept image files for profile photos
const fileFilter = (req, file, cb) => {
  console.log('File filter check:', {
    fieldname: file.fieldname,
    originalname: file.originalname,
    mimetype: file.mimetype,
    encoding: file.encoding
  });
  
  if (file.mimetype.startsWith('image/')) {
    console.log('✅ File accepted as image');
    cb(null, true);
  } else {
    console.log('❌ File rejected - not an image. MIME type:', file.mimetype);
    cb(new Error('Only image files are allowed'), false);
  }
};

// Set file size limit: 2MB per file for images
const limits = {
  fileSize: 2 * 1024 * 1024, // 2 MB
};

// Multer upload instance
const upload = multer({
  storage,
  fileFilter,
  limits,
});

module.exports = upload;
