// `npm run db:reset`: deletes every order and restores the seed catalog and stock.
import { migrateAuth } from './auth.js';
import { pool, reseed } from './db.js';

try {
  await migrateAuth();
  await reseed({ deleteOrders: true });
  console.log('Database reset: orders deleted, catalog and stock restored.');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
