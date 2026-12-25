const dotenv = require('dotenv');
const os = require('os');
const path = require('path');

// Load environment variables from .env.local and .env (without overwriting existing process.env)
dotenv.config({ path: path.resolve(__dirname, '../../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = process.env.NODE_ENV || 'development';
const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL);
const jwtSecret = process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production';

if (env === 'production') {
  const missing = [];
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'dev_jwt_secret_change_in_production') {
    missing.push('JWT_SECRET');
  }
  if (missing.length > 0) {
    throw new Error(
      `Missing or insecure required production environment variables: ${missing.join(', ')}`
    );
  }
}

function parseAllowedOrigins() {
  const rawList = [
    process.env.CLIENT_URL,
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null
  ]
    .filter(Boolean)
    .flatMap((entry) => String(entry).split(','))
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);

  return [...new Set(rawList)];
}

const defaultLocalUploadDir = isServerless
  ? path.join(os.tmpdir(), 'pharmalink-uploads')
  : path.resolve(__dirname, '../../uploads');

const config = {
  env,
  isServerless,
  port: parseInt(process.env.PORT || '3000', 10),
  clientUrl: process.env.CLIENT_URL || process.env.URL || 'http://localhost:3000',
  allowedOrigins: parseAllowedOrigins(),
  tursoUrl: process.env.TURSO_DATABASE_URL || 'file:./pharmalink_local.db',
  tursoAuthToken: process.env.TURSO_AUTH_TOKEN || '',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  superAdminEmail: String(process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase(),
  superAdminPassword: String(process.env.SUPER_ADMIN_PASSWORD || ''),
  storage: {
    provider: (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
    localDir: process.env.UPLOAD_DIR || defaultLocalUploadDir,
    maxFileSizeBytes: parseInt(process.env.MAX_FILE_SIZE_BYTES || String(20 * 1024 * 1024), 10),
    publicBaseUrl: process.env.PUBLIC_BASE_URL || '',
    s3: {
      bucket: process.env.AWS_S3_BUCKET || '',
      region: process.env.AWS_REGION || '',
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || ''
    },
    cloudinary: {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
      apiKey: process.env.CLOUDINARY_API_KEY || '',
      apiSecret: process.env.CLOUDINARY_API_SECRET || ''
    }
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || String(15 * 60 * 1000), 10),
    max: parseInt(process.env.RATE_LIMIT_MAX || '300', 10),
    authMax: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '30', 10)
  }
};

module.exports = config;
