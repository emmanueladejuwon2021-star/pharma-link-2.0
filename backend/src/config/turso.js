const path = require('path');

let client = null;

function isPlaceholderValue(val) {
  if (!val || typeof val !== 'string') return true;
  const trimmed = val.trim();
  return (
    !trimmed ||
    trimmed.includes('your-database.turso.io') ||
    trimmed.includes('your-turso-auth-token') ||
    trimmed.startsWith('your-')
  );
}

function isRemoteTursoUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /^(libsql|https?|wss?):\/\//i.test(url.trim());
}

function validateTursoUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) {
    throw new Error('TURSO_DATABASE_URL is empty.');
  }
  if (!isRemoteTursoUrl(url)) {
    return url;
  }

  const tursoSuffixMatches = url.match(/\.turso\.io/gi) || [];
  if (tursoSuffixMatches.length > 1) {
    throw new Error(
      'Invalid TURSO_DATABASE_URL: hostname contains a duplicated ".turso.io" suffix. Expected format: libsql://<database>-<org>.<region>.turso.io'
    );
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      'Invalid TURSO_DATABASE_URL format. Expected libsql://<database>-<org>.<region>.turso.io'
    );
  }

  if (!parsed.hostname) {
    throw new Error('Invalid TURSO_DATABASE_URL: missing hostname.');
  }

  return url;
}

function stripWrappingQuotes(val) {
  if (!val || typeof val !== 'string') return '';
  let cleaned = val.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function cleanAuthToken(rawToken) {
  let token = stripWrappingQuotes(rawToken);
  if (/^Bearer\s+/i.test(token)) {
    token = token.replace(/^Bearer\s+/i, '').trim();
  }
  // Remove any accidental embedded line breaks from copy/paste
  token = token.replace(/[\r\n]+/g, '');
  return token;
}

function getDefaultUrl() {
  const cleaned = stripWrappingQuotes(process.env.TURSO_DATABASE_URL);
  if (!isPlaceholderValue(cleaned)) {
    return cleaned;
  }
  if (process.env.NODE_ENV === 'test') {
    return ':memory:';
  }
  return `file:${path.resolve(process.cwd(), 'pharmalink_local.db')}`;
}

function inspectTursoConfig() {
  const rawUrl = stripWrappingQuotes(process.env.TURSO_DATABASE_URL);
  const token = cleanAuthToken(process.env.TURSO_AUTH_TOKEN);
  let urlHost = null;
  let urlScheme = null;
  try {
    if (isRemoteTursoUrl(rawUrl)) {
      const parsed = new URL(rawUrl);
      urlHost = parsed.hostname;
      urlScheme = parsed.protocol.replace(':', '');
    }
  } catch {
    urlHost = 'invalid-url';
  }

  let tokenFormat = 'missing';
  let tokenAccess = null;
  let tokenExpired = null;
  let tokenPayloadKeys = [];

  if (token && !isPlaceholderValue(token)) {
    const parts = token.split('.');
    if (parts.length === 3) {
      tokenFormat = 'jwt';
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
        tokenPayloadKeys = Object.keys(payload || {});
        if (typeof payload.a === 'string') {
          tokenAccess = payload.a; // e.g. 'rw' or 'ro'
        } else if (payload.p && typeof payload.p === 'object') {
          tokenAccess = Object.keys(payload.p).join(',');
        }
        if (typeof payload.exp === 'number') {
          tokenExpired = Date.now() >= payload.exp * 1000;
        } else {
          tokenExpired = false;
        }
      } catch {
        tokenFormat = 'malformed-jwt';
      }
    } else {
      tokenFormat = 'non-jwt';
    }
  }

  return {
    urlScheme,
    urlHost,
    tokenFormat,
    tokenAccess,
    tokenExpired,
    tokenPayloadKeys,
    hasJwtSecret: Boolean(stripWrappingQuotes(process.env.JWT_SECRET)),
    hasAdminEmail: Boolean(stripWrappingQuotes(process.env.ADMIN_EMAIL))
  };
}

function loadCreateClient(url) {
  const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL);
  if (isServerless && isRemoteTursoUrl(url)) {
    try {
      return require('@libsql/client/web').createClient;
    } catch {
      // Fallback to standard client if /web subpath is unavailable
    }
  }
  return require('@libsql/client').createClient;
}

function getTursoClient(overrideUrl) {
  if (client && !overrideUrl) {
    return client;
  }

  const rawUrl = overrideUrl || getDefaultUrl();
  const url = validateTursoUrl(rawUrl);
  const cleanedToken = cleanAuthToken(process.env.TURSO_AUTH_TOKEN);
  const authToken = !isPlaceholderValue(cleanedToken) ? cleanedToken : undefined;

  if (isRemoteTursoUrl(url) && !authToken) {
    console.warn(
      '[Turso] Remote TURSO_DATABASE_URL is set without TURSO_AUTH_TOKEN. Set TURSO_AUTH_TOKEN in your environment variables.'
    );
  }

  const createClient = loadCreateClient(url);
  const instance = createClient(
    authToken && isRemoteTursoUrl(url) ? { url, authToken } : { url }
  );

  client = instance;
  return instance;
}

async function closeTursoClient() {
  if (client) {
    if (typeof client.close === 'function') {
      client.close();
    }
    client = null;
  }
}

module.exports = {
  getTursoClient,
  closeTursoClient,
  getDefaultUrl,
  isRemoteTursoUrl,
  validateTursoUrl,
  inspectTursoConfig
};
