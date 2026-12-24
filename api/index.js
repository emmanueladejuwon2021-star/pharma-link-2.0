const app = require('../backend/src/app');
const { ensureDatabaseConnected } = require('../backend/src/config/database');

module.exports = async (req, res) => {
  const isHealthCheck = typeof req.url === 'string' && req.url.split('?')[0] === '/api/health';

  try {
    await ensureDatabaseConnected();
  } catch (err) {
    console.error('[Vercel API] Turso database initialization failed:', err.message);
    if (!isHealthCheck) {
      return res.status(503).json({
        success: false,
        status: 'error',
        message: 'Database unavailable. Verify TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel environment variables.'
      });
    }
  }

  return app(req, res);
};
