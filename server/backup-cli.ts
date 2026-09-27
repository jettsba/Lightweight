// Take a backup right now. The server also does this nightly on its own.
import { join, resolve } from 'node:path';
import { runBackup } from './backup.ts';

const dataDir = resolve(process.env.DATA_DIR ?? './data-store');
const file = await runBackup({
  dbFile: process.env.DB_FILE ?? join(dataDir, 'lightweight.db'),
  dir: resolve(process.env.BACKUP_DIR ?? join(dataDir, 'backups')),
  keep: Number(process.env.BACKUP_KEEP ?? 14),
});
console.log(`backed up to ${file} (+ .sql)`);
