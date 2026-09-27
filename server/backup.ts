import { mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { backup as sqliteBackup, DatabaseSync } from 'node:sqlite';

export interface BackupOptions {
  dbFile: string;
  dir: string;
  /** How many of each kind to keep. */
  keep?: number;
}

/**
 * A consistent copy taken while the app keeps writing — SQLite's own backup API,
 * which a plain file copy cannot match on a live WAL database. Writes two files:
 * a .db to restore from, and a .sql dump that is readable without this app.
 */
export async function runBackup({ dbFile, dir, keep = 14 }: BackupOptions): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const target = join(dir, `lightweight-${stamp}.db`);

  const source = new DatabaseSync(dbFile, { readOnly: true });
  try {
    await sqliteBackup(source, target);

    const schema = source
      .prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'")
      .all() as { sql: string }[];
    const lines = ['PRAGMA foreign_keys = OFF;', 'BEGIN;', ...schema.map((r) => `${r.sql};`)];
    const tables = source
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as { name: string }[];
    for (const t of tables) {
      for (const row of source.prepare(`SELECT * FROM "${t.name}"`).all() as Record<string, unknown>[]) {
        const cols = Object.keys(row).map((c) => `"${c}"`).join(', ');
        const vals = Object.values(row)
          .map((v) =>
            v === null ? 'NULL' : typeof v === 'number' || typeof v === 'bigint' ? String(v) : `'${String(v).replaceAll("'", "''")}'`,
          )
          .join(', ');
        lines.push(`INSERT INTO "${t.name}" (${cols}) VALUES (${vals});`);
      }
    }
    lines.push('COMMIT;');
    writeFileSync(join(dir, `lightweight-${stamp}.sql`), `${lines.join('\n')}\n`);
  } finally {
    source.close();
  }

  for (const ext of ['.db', '.sql']) {
    const old = readdirSync(dir)
      .filter((f) => f.startsWith('lightweight-') && f.endsWith(ext))
      .map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t)
      .slice(keep);
    for (const o of old) unlinkSync(join(dir, o.f));
  }
  return target;
}

/**
 * Runs the backup every day at `at` ("HH:MM" local, or "off"). Returns a stop function.
 * A timer rather than cron, so the container needs nothing installed beside node.
 */
export function scheduleBackup(at: string, opts: BackupOptions): () => void {
  const m = /^(\d{1,2}):(\d{2})$/.exec(at.trim());
  if (!m) return () => {};
  const [hh, mm] = [Number(m[1]), Number(m[2])];
  let timer: NodeJS.Timeout;
  const tick = () => {
    const now = new Date();
    const next = new Date(now);
    next.setHours(hh, mm, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    timer = setTimeout(() => {
      runBackup(opts)
        .then((f) => console.log(`backup written: ${f}`))
        .catch((e) => console.error('backup failed', e));
      tick();
      // setTimeout caps around 24.8 days; a daily gap is always inside that.
    }, next.getTime() - now.getTime());
    timer.unref();
  };
  tick();
  return () => clearTimeout(timer);
}
