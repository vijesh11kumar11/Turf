const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const UPLOAD_DIR = path.join(__dirname, '../uploads');

// Generate unique filenames
const generateFilename = (prefix, originalname) => {
  const ext = path.extname(originalname).toLowerCase();
  const rand = crypto.randomBytes(8).toString('hex');
  return `${prefix}-${Date.now()}-${rand}${ext}`;
};

// Create multer storage
const createStorage = (destination = UPLOAD_DIR, prefix = '') => {
  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, destination),
    filename: (req, file, cb) => cb(null, generateFilename(prefix, file.originalname)),
  });
};

// File filters
const imageFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) cb(null, true);
  else cb(new Error('Only image files are allowed'), false);
};

const mediaFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) cb(null, true);
  else cb(new Error('Only image and video files are allowed'), false);
};

// Middleware to enforce total size or count limits
const enforceTotalLimits = (maxFiles, maxTotalSize) => {
  return (req, res, next) => {
    let totalSize = 0;
    let fileCount = 0;

    req.files.forEach(file => {
      totalSize += file.size;
      fileCount++;
    });

    if (fileCount > maxFiles) {
      return next(new Error(`Exceeded maximum file count of ${maxFiles}`));
    }

    if (totalSize > maxTotalSize) {
      return next(new Error(`Exceeded maximum total upload size of ${maxTotalSize / (1024 * 1024)} MB`));
    }

    next();
  };
};

// Create multer upload instance
const createUpload = (storage, fileFilter, limits) => {
  return multer({ storage, fileFilter, limits });
};

module.exports = {
  createStorage,
  imageFilter,
  mediaFilter,
  createUpload,
  enforceTotalLimits,
};
