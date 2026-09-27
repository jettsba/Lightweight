// Clears logged workouts and body data, keeps the program. Refuses without --yes.
import { resolve } from 'node:path';
import { openDatabase } from '../server/db.ts';

if (!process.argv.includes('--yes')) {
  console.error('This deletes every logged workout and body measurement.\nRe-run with --yes if that is what you want.');
  process.exit(1);
}
const file = process.env.DB_FILE ?? resolve(process.env.DATA_DIR ?? './data-store', 'lightweight.db');
const db = openDatabase(file);
await db.batch([
  db.prepare('DELETE FROM workouts'),
  db.prepare('DELETE FROM body_metrics'),
  db.prepare('UPDATE profile SET name = NULL'),
]);
db.close();
console.log(`cleared ${file}`);
