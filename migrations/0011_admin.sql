-- The owner's admin (admin.lightweight.lol): marking accounts, blocking them, a log of what was
-- done, and the landing's visitor count.

-- Test and staff accounts, kept out of every figure. The owner and *@example.com are left out
-- without it; this is for the rest.
ALTER TABLE users ADD COLUMN internal INTEGER NOT NULL DEFAULT 0;
-- Blocked: sessions end and no code is sent (api/auth.ts). Null when the account is open.
ALTER TABLE users ADD COLUMN blocked_at TEXT;

-- Every action taken from the admin, with the address it was taken on: the row outlives the account.
CREATE TABLE admin_log (
  id      INTEGER PRIMARY KEY,
  at      TEXT NOT NULL,
  action  TEXT NOT NULL,
  user_id TEXT,
  email   TEXT,
  detail  TEXT
);

-- The landing, counted without cookies: a visitor is a hash of the day's salt, the address and the
-- browser, so the same person on the same day counts once, and nobody can be followed from one day
-- to the next or back to an address. One row per visitor, day and kind ('view', or 'open' for a tap
-- on "open the app"); the first page, referrer and campaign of the day ride along.
CREATE TABLE landing_hits (
  day      TEXT NOT NULL,
  visitor  TEXT NOT NULL,
  kind     TEXT NOT NULL CHECK (kind IN ('view', 'open')),
  lang     TEXT,
  path     TEXT,
  referrer TEXT,
  source   TEXT,
  PRIMARY KEY (day, visitor, kind)
) WITHOUT ROWID;

-- Today's salt only: yesterday's is deleted when today's is made, which is what makes a visitor
-- impossible to recognise across days.
CREATE TABLE landing_salt (
  day  TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
