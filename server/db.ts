import { DatabaseSync, type StatementSync } from 'node:sqlite';

/**
 * The database surface the query layer speaks. It was written against Cloudflare D1;
 * this is the same shape over local SQLite, so every query in api/ stayed as it was.
 */
export interface Row {
  [column: string]: unknown;
}

export interface PreparedStatement {
  bind(...values: unknown[]): PreparedStatement;
  all<T = Row>(): Promise<{ results: T[] }>;
  first<T = Row>(): Promise<T | null>;
  run(): Promise<{ changes: number }>;
}

export interface Db {
  prepare(sql: string): PreparedStatement;
  /** All statements in one transaction: either every write lands or none does. */
  batch(statements: PreparedStatement[]): Promise<{ results: Row[] }[]>;
  close(): void;
}

/** node:sqlite hands back null-prototype rows; the app expects plain objects. */
const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;

class Stmt implements PreparedStatement {
  readonly #stmt: StatementSync;
  readonly #values: unknown[];

  constructor(stmt: StatementSync, values: unknown[] = []) {
    this.#stmt = stmt;
    this.#values = values;
  }

  bind(...values: unknown[]): PreparedStatement {
    return new Stmt(this.#stmt, values);
  }

  async all<T = Row>(): Promise<{ results: T[] }> {
    return { results: this.#stmt.all(...(this.#values as never[])).map((r) => plain<T>(r)) };
  }

  async first<T = Row>(): Promise<T | null> {
    const row = this.#stmt.get(...(this.#values as never[]));
    return row === undefined ? null : plain<T>(row);
  }

  async run(): Promise<{ changes: number }> {
    const r = this.#stmt.run(...(this.#values as never[]));
    return { changes: Number(r.changes) };
  }

  /** Runs the statement inside a batch and returns its rows; writes return []. */
  execInBatch(): Row[] {
    return this.#stmt.all(...(this.#values as never[])).map((r) => plain<Row>(r));
  }
}

class SqliteDb implements Db {
  readonly #handle: DatabaseSync;

  constructor(handle: DatabaseSync) {
    this.#handle = handle;
  }

  prepare(sql: string): PreparedStatement {
    return new Stmt(this.#handle.prepare(sql));
  }

  async batch(statements: PreparedStatement[]): Promise<{ results: Row[] }[]> {
    // One transaction for the whole batch: reads see a consistent snapshot and
    // a failed write rolls the others back, the way the query layer assumes.
    this.#handle.exec('BEGIN IMMEDIATE');
    try {
      const out = statements.map((s) => ({ results: (s as Stmt).execInBatch() }));
      this.#handle.exec('COMMIT');
      return out;
    } catch (e) {
      this.#handle.exec('ROLLBACK');
      throw e;
    }
  }

  close(): void {
    this.#handle.close();
  }
}

export function openDatabase(file: string): Db {
  const handle = new DatabaseSync(file);
  // WAL survives an unclean shutdown and lets a backup read while the app writes.
  handle.exec('PRAGMA journal_mode = WAL');
  handle.exec('PRAGMA synchronous = NORMAL');
  handle.exec('PRAGMA foreign_keys = ON');
  handle.exec('PRAGMA busy_timeout = 5000');
  return new SqliteDb(handle);
}
