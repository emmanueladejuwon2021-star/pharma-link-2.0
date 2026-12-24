const app = require('./app');
const config = require('./config');
const { connectDatabase, disconnectDatabase, getDatabaseStatus } = require('./config/database');

async function startServer() {
  try {
    try {
      await connectDatabase();
      const dbStatus = getDatabaseStatus();
      console.log(`[PharmaLink API] Database connected (${dbStatus.mode}): ${dbStatus.url}`);
    } catch (dbErr) {
      console.warn(`[Warning] Database not available (${dbErr.message}). API running in detached DB mode.`);
    }

    const server = app.listen(config.port, '0.0.0.0', () => {
      console.log(`[PharmaLink API] Server running in ${config.env} mode on http://0.0.0.0:${config.port}`);
    });

    const shutdown = async (signal) => {
      console.log(`\nReceived ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    console.error('Fatal server boot error:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
