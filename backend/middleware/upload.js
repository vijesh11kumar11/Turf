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

// Combined file filter for owner profile setup (images + PDFs)
const ownerProfileFilter = (req, file, cb) => {
  console.log('Owner profile filter check:', {
    fieldname: file.fieldname,
    originalname: file.originalname,
    mimetype: file.mimetype,
    encoding: file.encoding
  });
  
  // Profile photo should be image
  if (file.fieldname === 'profilePhoto' && file.mimetype.startsWith('image/')) {
    console.log('✅ Profile photo accepted as image');
    cb(null, true);
  }
  // GST and Land documents should be PDF
  else if ((file.fieldname === 'gstDoc' || file.fieldname === 'landDoc') && file.mimetype === 'application/pdf') {
    console.log('✅ Document accepted as PDF');
    cb(null, true);
  }
  // Any image file for general fields
  else if (file.mimetype.startsWith('image/')) {
    console.log('✅ Image file accepted');
    cb(null, true);
  }
  else {
    console.log('❌ File rejected. Expected: images for photos, PDFs for documents. Got:', file.mimetype);
    cb(new Error(`Invalid file type for ${file.fieldname}. Expected: ${file.fieldname === 'gstDoc' || file.fieldname === 'landDoc' ? 'PDF' : 'image'}`), false);
  }
};

// Set file size limit: 2MB per file for images, 5MB for PDFs
const limits = {
  fileSize: 5 * 1024 * 1024, // 5 MB (to accommodate PDFs)
};

// Multer upload instance for regular image uploads
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 2 * 1024 * 1024, // 2 MB for images
  },
});

// Owner profile upload instance (handles both images and PDFs)
const ownerProfileUpload = multer({
  storage,
  fileFilter: ownerProfileFilter,
  limits,
});

// PDF file filter for owner documents
const pdfFileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    cb(new Error('Only PDF files are allowed'), false);
  }
};

// PDF upload limits: 5MB per file
const pdfLimits = {
  fileSize: 5 * 1024 * 1024, // 5 MB
};

// PDF upload instance for owner documents
const pdfUpload = multer({
  storage,
  fileFilter: pdfFileFilter,
  limits: pdfLimits,
});

module.exports = upload;
module.exports.ownerProfileUpload = ownerProfileUpload;
module.exports.pdfUpload = pdfUpload;
module.exports.pdfFileFilter = pdfFileFilter;
module.exports.pdfLimits = pdfLimits;
