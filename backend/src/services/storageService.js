const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

function sanitizeFilename(originalName) {
  const ext = path.extname(originalName || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
  const base = path
    .basename(originalName || 'file', path.extname(originalName || ''))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 60);
  const unique = crypto.randomBytes(6).toString('hex');
  return `${Date.now()}-${unique}-${base || 'material'}${ext}`;
}

async function saveToLocal(file, folder = 'materials') {
  const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, '');
  const targetDir = path.join(config.storage.localDir, safeFolder);
  await fs.promises.mkdir(targetDir, { recursive: true });

  const storedName = sanitizeFilename(file.originalname);
  const targetPath = path.join(targetDir, storedName);
  await fs.promises.writeFile(targetPath, file.buffer);

  const relativePath = `/uploads/${safeFolder}/${storedName}`;
  const baseUrl = config.storage.publicBaseUrl.replace(/\/$/, '');

  return {
    provider: 'local',
    key: `${safeFolder}/${storedName}`,
    fileUrl: baseUrl ? `${baseUrl}${relativePath}` : relativePath,
    fileName: file.originalname || storedName,
    fileSizeBytes: file.size || file.buffer.length,
    mimeType: file.mimetype || 'application/octet-stream'
  };
}

async function saveToS3() {
  const error = new Error(
    'S3 storage provider is configured (STORAGE_PROVIDER=s3) but the AWS SDK adapter is not installed. Install @aws-sdk/client-s3 and configure AWS_S3_BUCKET, AWS_REGION, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY.'
  );
  error.statusCode = 501;
  throw error;
}

async function saveToCloudinary() {
  const error = new Error(
    'Cloudinary storage provider is configured (STORAGE_PROVIDER=cloudinary) but the Cloudinary SDK adapter is not installed. Install cloudinary and configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
  );
  error.statusCode = 501;
  throw error;
}

async function uploadFile(file, options = {}) {
  if (!file || !file.buffer) {
    const error = new Error('No file buffer provided for upload.');
    error.statusCode = 400;
    throw error;
  }

  const folder = options.folder || 'materials';
  const provider = config.storage.provider;

  if (provider === 's3') {
    return saveToS3(file, folder);
  }
  if (provider === 'cloudinary') {
    return saveToCloudinary(file, folder);
  }
  return saveToLocal(file, folder);
}

async function deleteFile(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return false;
  if (config.storage.provider !== 'local') return false;

  const marker = '/uploads/';
  const idx = fileUrl.indexOf(marker);
  if (idx === -1) return false;

  const relative = fileUrl.slice(idx + marker.length);
  const baseDir = path.resolve(config.storage.localDir);
  const resolved = path.resolve(baseDir, relative);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return false;
  }

  try {
    await fs.promises.unlink(resolved);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    throw err;
  }
}

module.exports = {
  uploadFile,
  deleteFile,
  sanitizeFilename
};
