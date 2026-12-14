// A D1-shaped wrapper over node:sqlite, for tests only.
import { DatabaseSync } from 'node:sqlite';

export function fakeD1(pathOrDb = ':memory:') {
  const db = typeof pathOrDb === 'string' ? new DatabaseSync(pathOrDb) : pathOrDb;
  const bound = (sql, args) => ({
    async all() {
      return { results: db.prepare(sql).all(...args), success: true };
    },
    async first() {
      return db.prepare(sql).get(...args) ?? null;
    },
  });
  return {
    raw: db,
    prepare(sql) {
      return { ...bound(sql, []), bind: (...args) => bound(sql, args) };
    },
  };
}
