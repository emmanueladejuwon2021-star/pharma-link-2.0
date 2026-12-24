const path = require('path');
const {
  getTursoClient,
  closeTursoClient,
  getDefaultUrl,
  isRemoteTursoUrl,
  inspectTursoConfig
} = require('./turso');
const { initializeTursoSchema } = require('./schema');

let connected = false;
let currentUrl = null;
let connectPromise = null;
let lastFallbackReason = null;

function sanitizeErrorMessage(msg) {
  return String(msg || 'Unknown connection error')
    .replace(/authToken=[^&\s]+/gi, 'authToken=[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .slice(0, 200);
}

/**
 * Connect to Turso (libSQL) database and ensure schema exists.
 * In local development, falls back to a local SQLite file when remote Turso is unreachable.
 * In serverless production (e.g. Netlify Functions), remote Turso failures are surfaced clearly
 * instead of silently writing to an ephemeral filesystem.
 */
async function connectDatabase(uri) {
  const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL);
  try {
    const db = getTursoClient(uri);
    await initializeTursoSchema(db);
    await db.execute('SELECT 1');
    connected = true;
    currentUrl = uri || getDefaultUrl();
    lastFallbackReason = null;
    return db;
  } catch (err) {
    const targetUrl = uri || getDefaultUrl();
    if (!uri && !isServerless && !targetUrl.startsWith('file:') && targetUrl !== ':memory:') {
      lastFallbackReason = sanitizeErrorMessage(err.message);
      console.warn(`Remote Turso connection failed (${lastFallbackReason}); falling back to local SQLite file.`);
      await closeTursoClient();
      const fallbackUrl = `file:${path.resolve(process.cwd(), 'pharmalink_local.db')}`;
      const db = getTursoClient(fallbackUrl);
      await initializeTursoSchema(db);
      await db.execute('SELECT 1');
      connected = true;
      currentUrl = fallbackUrl;
      return db;
    }
    connected = false;
    console.error('Database connection failed:', sanitizeErrorMessage(err.message));
    throw err;
  }
}

/**
 * Idempotent, concurrency-safe initializer for serverless cold starts (e.g. Netlify Functions).
 */
async function ensureDatabaseConnected(uri) {
  if (connected && !uri) {
    return getTursoClient();
  }
  if (!connectPromise) {
    connectPromise = connectDatabase(uri).catch((err) => {
      connectPromise = null;
      throw err;
    });
  }
  return connectPromise;
}

/**
 * Disconnect Turso database client gracefully.
 */
async function disconnectDatabase() {
  await closeTursoClient();
  connected = false;
  currentUrl = null;
  connectPromise = null;
  lastFallbackReason = null;
}

/**
 * Get current database connection status (never exposes auth tokens or query strings).
 */
function getDatabaseStatus() {
  const remote = isRemoteTursoUrl(currentUrl);
  const configuredRemote = isRemoteTursoUrl(getDefaultUrl());
  const hasAuthToken = Boolean(process.env.TURSO_AUTH_TOKEN && process.env.TURSO_AUTH_TOKEN.trim());
  const isProd = process.env.NODE_ENV === 'production';
  return {
    connected,
    state: connected ? 'connected' : 'disconnected',
    engine: 'turso/libsql',
    mode: currentUrl ? (remote ? 'turso-remote' : 'local-sqlite') : 'disconnected',
    configuredRemote,
    hasAuthToken,
    ...(lastFallbackReason ? { fallbackReason: lastFallbackReason } : {}),
    ...(!isProd ? { diagnostics: inspectTursoConfig() } : {}),
    url: currentUrl
      ? remote
        ? currentUrl.split('?')[0]
        : currentUrl
      : null
  };
}

module.exports = {
  connectDatabase,
  ensureDatabaseConnected,
  disconnectDatabase,
  getDatabaseStatus,
  getTursoClient
};
