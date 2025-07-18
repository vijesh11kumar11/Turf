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

// Accept only PDF files
const fileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    cb(new Error('Only PDF files are allowed'), false);
  }
};

// Set file size limit: 5MB per file (optional)
const limits = {
  fileSize: 5 * 1024 * 1024, // 5 MB
};

// Multer upload instance
const upload = multer({
  storage,
  fileFilter,
  limits,
});

module.exports = upload;
