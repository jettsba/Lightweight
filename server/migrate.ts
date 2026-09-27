import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Applies every migrations/NNNN_*.sql that has not run yet, in filename order,
 * each in its own transaction. Applied names are tracked in a `migrations` table, so re-running is a no-op.
 */
export function migrate(file: string, dir: string): string[] {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');

  const done = new Set(db.prepare('SELECT name FROM migrations').all().map((r) => String((r as { name: string }).name)));
  const applied: string[] = [];

  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(name)) continue;
    const sql = readFileSync(join(dir, name), 'utf8');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(sql);
      db.prepare('INSERT INTO migrations (name, applied_at) VALUES (?, ?)').run(name, new Date().toISOString());
      db.exec('COMMIT');
      applied.push(name);
    } catch (e) {
      db.exec('ROLLBACK');
      db.close();
      throw new Error(`migration ${name} failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  db.close();
  return applied;
}
