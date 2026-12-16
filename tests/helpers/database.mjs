import { DatabaseSync } from 'node:sqlite';

import { initializeProductDatabase } from '../../src/products/product-store.ts';

// Run production SQL and transaction callbacks against real SQLite, replacing
// only Expo's native bridge. Uninitialized connections exercise schema upgrades.
export async function database(t, initialize = true) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const db = {
    async execAsync(sql) {
      sqlite.exec(sql);
    },
    async runAsync(sql, params = []) {
      return sqlite.prepare(sql).run(...params);
    },
    async getFirstAsync(sql, params = []) {
      return sqlite.prepare(sql).get(...params) ?? null;
    },
    async getAllAsync(sql, params = []) {
      return sqlite.prepare(sql).all(...params);
    },
    async withTransactionAsync(task) {
      sqlite.exec('BEGIN');
      try {
        await task();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  if (initialize) await initializeProductDatabase(db);
  return db;
}
