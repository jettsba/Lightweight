-- Accounts. Sign-in is an email address plus a six-digit code sent to it; there is no password.
-- The one person who used the app before this migration keeps everything: a user row is built
-- from the existing profile and every workout and measurement is stamped with it.

CREATE TABLE users (
  id           TEXT PRIMARY KEY,
  email        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name         TEXT,
  age          INTEGER,
  height       REAL,
  created_at   TEXT NOT NULL,
  last_seen_at TEXT
);

-- One live code per address: asking for another replaces it rather than opening a second door.
CREATE TABLE login_codes (
  email      TEXT PRIMARY KEY COLLATE NOCASE,
  code_hash  TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- Only the hash of a session token is stored, so the database never holds something you
-- could sign in with.
CREATE TABLE sessions (
  token_hash   TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  user_agent   TEXT
);
CREATE INDEX sessions_user ON sessions (user_id);

-- Nullable on purpose: migrate.ts runs each file in a transaction, and the table rebuild that
-- a NOT NULL column would need cannot turn foreign keys off inside one. Non-null is enforced
-- in the API, which never writes a row without a user.
ALTER TABLE workouts     ADD COLUMN user_id TEXT REFERENCES users(id);
ALTER TABLE body_metrics ADD COLUMN user_id TEXT REFERENCES users(id);

-- "At most one workout in progress" has to mean per person, not per server.
DROP INDEX workouts_one_active;
CREATE UNIQUE INDEX workouts_one_active ON workouts (user_id, status) WHERE status = 'active';
CREATE INDEX workouts_user ON workouts (user_id, status);
CREATE INDEX body_metrics_user ON body_metrics (user_id, measured_at);

-- The account that existed before accounts did. The address is a placeholder; the server
-- claims it on start from OWNER_EMAIL, so nobody has to remember a manual SQL step.
INSERT INTO users (id, email, name, age, height, created_at)
SELECT 'u1', 'owner@localhost', name, age, height, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM profile WHERE id = 1;

UPDATE workouts     SET user_id = 'u1' WHERE user_id IS NULL;
UPDATE body_metrics SET user_id = 'u1' WHERE user_id IS NULL;

-- `profile` is deliberately left in place. The app stops reading it here; a later migration
-- drops it once this path has run in production for a while. Removing the only copy of the
-- owner's name in the same release that starts writing it elsewhere is how data gets lost.
