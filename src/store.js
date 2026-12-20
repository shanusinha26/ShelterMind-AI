import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export function openStore(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    location TEXT NOT NULL,
    payload TEXT NOT NULL
  ); CREATE INDEX IF NOT EXISTS plans_created_at ON plans(created_at DESC);`);
  const insert = db.prepare('INSERT INTO plans VALUES (?, ?, ?, ?)');
  const list = db.prepare('SELECT id, created_at, location FROM plans ORDER BY created_at DESC, rowid DESC LIMIT 100');
  const get = db.prepare('SELECT payload FROM plans WHERE id = ?');
  return {
    save(plan) {
      const record = { ...plan, id: randomUUID(), createdAt: new Date().toISOString() };
      insert.run(record.id, record.createdAt, record.input.location, JSON.stringify(record));
      return record;
    },
    list() { return list.all().map(r => ({ id: r.id, location: r.location, createdAt: r.created_at })); },
    get(id) { const row = get.get(id); return row ? JSON.parse(row.payload) : null; },
    close() { db.close(); }
  };
}
