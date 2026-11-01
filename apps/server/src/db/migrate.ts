import { env } from '../config/env';
import { PostgresPostgisAdapter } from './postgresAdapter';

async function run() {
  const adapter = new PostgresPostgisAdapter(env.databaseUrl);
  await adapter.init();
  const health = await adapter.healthCheck();
  console.log('Migration and seed completed:', health);
  await adapter.close();
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
