const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

let cloudinaryPromise = null;

function isCloudinaryConfigured() {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
  return Boolean(cloudName && apiKey && apiSecret);
}

async function getCloudinaryClient() {
  if (!cloudinaryPromise) {
    cloudinaryPromise = import('cloudinary')
      .then((mod) => {
        const cld = mod.v2 || mod.default?.v2 || mod.default || mod;
        cld.config({
          cloud_name: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
          api_key: (process.env.CLOUDINARY_API_KEY || '').trim(),
          api_secret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
          secure: true
        });
        return cld;
      })
      .catch((err) => {
        cloudinaryPromise = null;
        throw err;
      });
  }
  return cloudinaryPromise;
}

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

async function saveToCloudinary(file, folder = 'materials') {
  if (!isCloudinaryConfigured()) {
    const error = new Error(
      'Cloudinary credentials are missing. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your environment variables.'
    );
    error.statusCode = 500;
    throw error;
  }

  const cld = await getCloudinaryClient();
  const safeFolder = `bdpharm/${String(folder || 'materials').replace(/[^a-zA-Z0-9/_-]/g, '')}`;
  const storedName = sanitizeFilename(file.originalname);
  const basePublicId = path.basename(storedName, path.extname(storedName));
  const mime = String(file.mimetype || '');
  const resourceType = mime.startsWith('image/')
    ? 'image'
    : mime.startsWith('video/')
    ? 'video'
    : 'raw';

  const result = await new Promise((resolve, reject) => {
    const stream = cld.uploader.upload_stream(
      {
        folder: safeFolder,
        public_id: basePublicId,
        resource_type: resourceType,
        use_filename: false,
        overwrite: false
      },
      (err, uploadResult) => {
        if (err) reject(err);
        else resolve(uploadResult);
      }
    );
    stream.end(file.buffer);
  });

  return {
    provider: 'cloudinary',
    key: result.public_id,
    fileUrl: result.secure_url || result.url,
    fileName: file.originalname || storedName,
    fileSizeBytes: result.bytes || file.size || file.buffer.length,
    mimeType: file.mimetype || 'application/octet-stream'
  };
}

async function saveToS3() {
  const error = new Error(
    'S3 storage provider is configured (STORAGE_PROVIDER=s3) but the AWS SDK adapter is not installed. Use Cloudinary (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) instead.'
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

  if (provider === 'cloudinary' || (provider === 'local' && isCloudinaryConfigured())) {
    return saveToCloudinary(file, folder);
  }
  if (provider === 's3') {
    return saveToS3(file, folder);
  }
  return saveToLocal(file, folder);
}

async function deleteFile(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return false;

  // Delete from Cloudinary if it's a Cloudinary URL and credentials are configured
  if (fileUrl.includes('res.cloudinary.com') && isCloudinaryConfigured()) {
    try {
      const cld = await getCloudinaryClient();
      const match = fileUrl.match(/\/(?:image|video|raw)\/upload\/(?:v\d+\/)?(.+?)(?:\.[^/.?#]+)?$/i);
      if (match && match[1]) {
        const resourceType = fileUrl.includes('/video/upload/')
          ? 'video'
          : fileUrl.includes('/raw/upload/')
          ? 'raw'
          : 'image';
        await cld.uploader.destroy(match[1], { resource_type: resourceType });
        return true;
      }
    } catch (err) {
      console.error('[Cloudinary] Failed to delete file:', err.message);
      return false;
    }
  }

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
  sanitizeFilename,
  isCloudinaryConfigured
};
