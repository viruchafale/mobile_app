import path from 'node:path';
import dotenv from 'dotenv';

// Load root .env if present, then server .env
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://gridlock:gridlock_dev_password@localhost:5432/gridlock',
  useLocalDbFallback: process.env.USE_LOCAL_DB_FALLBACK !== 'false',
  sqlitePath:
    process.env.SQLITE_PATH ||
    path.resolve(__dirname, '../../data/gridlock.sqlite'),
  pythonBin: process.env.PYTHON_BIN || 'python3',
  mlDir: path.resolve(__dirname, '../../../../ml'),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  osrmBaseUrl: process.env.OSRM_BASE_URL || 'https://router.project-osrm.org',
};
