import { env } from '../config/env';
import { PostgresPostgisAdapter } from './postgresAdapter';
import { SqliteFallbackAdapter } from './sqliteFallbackAdapter';
import { DatabaseAdapter } from './types';

let activeAdapter: DatabaseAdapter | null = null;

export async function initDatabase(): Promise<DatabaseAdapter> {
  if (activeAdapter) return activeAdapter;

  const pgAdapter = new PostgresPostgisAdapter(env.databaseUrl);
  try {
    await pgAdapter.init();
    activeAdapter = pgAdapter;
    console.log('[DB] Connected to PostgreSQL + PostGIS');
    return activeAdapter;
  } catch (pgErr) {
    await pgAdapter.close().catch(() => undefined);
    if (!env.useLocalDbFallback) {
      throw pgErr;
    }
    const reason = pgErr instanceof Error ? pgErr.message : String(pgErr);
    console.warn(
      `[DB] PostgreSQL+PostGIS unavailable (${reason}). Falling back to local SQLite persistence at ${env.sqlitePath}. Run "docker compose up -d" to enable PostGIS.`
    );
    const sqliteAdapter = new SqliteFallbackAdapter(env.sqlitePath);
    await sqliteAdapter.init();
    activeAdapter = sqliteAdapter;
    return activeAdapter;
  }
}

export function getDb(): DatabaseAdapter {
  if (!activeAdapter) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return activeAdapter;
}
