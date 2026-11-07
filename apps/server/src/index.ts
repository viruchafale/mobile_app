import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { getDb, initDatabase } from './db';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiRouter } from './routes';
import { predictionService } from './services/predictionService';

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  if (env.nodeEnv !== 'test') {
    app.use(morgan('short'));
  }

  app.get('/', (_req, res) => {
    res.json({
      name: 'GridLock API',
      scope: 'Delhi NCR Spatio-Temporal Traffic Mobility Predictor',
      health: '/api/health',
    });
  });

  app.use('/api', apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

async function startServer() {
  await initDatabase();
  await predictionService.syncModelRegistry().catch((err) => {
    console.warn('[ModelRegistry] Sync skipped:', err);
  });

  const app = createApp();
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`[GridLock API] Listening on http://0.0.0.0:${env.port} (db: ${getDb().mode})`);
  });

  const shutdown = async () => {
    console.log('[GridLock API] Shutting down...');
    predictionService.shutdown();
    server.close(async () => {
      await getDb().close().catch(() => undefined);
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start GridLock server:', err);
    process.exit(1);
  });
}
