const serverless = require('serverless-http');
const app = require('../../backend/src/app');
const { ensureDatabaseConnected } = require('../../backend/src/config/database');

const FN_PREFIX = '/.netlify/functions/api';

const expressHandler = serverless(app, {
  binary: [
    'multipart/form-data',
    'application/pdf',
    'application/octet-stream',
    'image/*'
  ]
});

function normalizeEventPath(event) {
  const currentPath = event.path || '/';
  if (currentPath === FN_PREFIX || currentPath === `${FN_PREFIX}/`) {
    return { ...event, path: '/api' };
  }
  if (currentPath.startsWith(`${FN_PREFIX}/`)) {
    return { ...event, path: `/api${currentPath.slice(FN_PREFIX.length)}` };
  }
  return event;
}

exports.handler = async (event, context) => {
  // Keep Lambda container warm across Turso connections without waiting on idle sockets
  context.callbackWaitsForEmptyEventLoop = false;

  const normalizedEvent = normalizeEventPath(event);
  const isHealthCheck = normalizedEvent.path === '/api/health';

  try {
    await ensureDatabaseConnected();
  } catch (err) {
    console.error('[Netlify API] Turso database initialization failed:', err.message);
    if (!isHealthCheck) {
      return {
        statusCode: 503,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          status: 'error',
          message:
            'Database unavailable. Verify TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Netlify environment variables.'
        })
      };
    }
  }

  return expressHandler(normalizedEvent, context);
};
