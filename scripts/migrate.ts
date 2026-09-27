// Applies pending migrations. Runs on every container start, and can be run by hand.
import { resolve } from 'node:path';
import { migrate } from '../server/migrate.ts';

const file = process.env.DB_FILE ?? resolve(process.env.DATA_DIR ?? './data-store', 'lightweight.db');
const applied = migrate(file, resolve(process.env.MIGRATIONS_DIR ?? './migrations'));
console.log(applied.length ? `applied: ${applied.join(', ')}` : 'nothing to apply');
console.log(`database: ${file}`);
