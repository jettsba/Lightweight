-- Photos for exercises (docs/EDITOR.md §10). In the database rather than on disk: the nightly
-- backup already covers it, a delete is one statement, and there are no paths to get wrong.
-- The id is the sha256 of the bytes, so the same photo is stored once, however many plans and
-- imported copies point at it.
CREATE TABLE media (
  id         TEXT PRIMARY KEY,
  user_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  mime       TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/webp')),
  bytes      INTEGER NOT NULL,
  data       BLOB NOT NULL,
  created_at TEXT NOT NULL
);
ALTER TABLE plan_exercises ADD COLUMN photo_id TEXT REFERENCES media(id);
