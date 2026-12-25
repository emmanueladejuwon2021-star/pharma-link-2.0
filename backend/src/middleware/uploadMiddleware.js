const multer = require('multer');
const config = require('../config');

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'image/jpeg',
  'image/png',
  'image/webp'
]);

const effectiveMaxFileBytes = process.env.VERCEL
  ? Math.min(config.storage.maxFileSizeBytes, 4 * 1024 * 1024)
  : config.storage.maxFileSizeBytes;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: effectiveMaxFileBytes
  },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      const error = new Error(
        `Unsupported file type: ${file.mimetype}. Allowed types: PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, TXT, JPEG, PNG, WEBP.`
      );
      error.statusCode = 400;
      cb(error, false);
    }
  }
});

module.exports = {
  ALLOWED_MIME_TYPES,
  uploadMaterialFile: upload.single('file')
};
