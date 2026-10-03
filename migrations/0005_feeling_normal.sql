-- Feeling gets a third value, 'normal', and it is what a card holds when neither Light nor
-- Heavy was tapped. Every log saved so far without a mark becomes 'normal'.
--
-- SQLite cannot change a CHECK constraint, so exercise_logs is rebuilt — and the order below is
-- the whole point. Migrations run with foreign_keys ON, and DROP TABLE runs an implicit DELETE
-- first: dropping exercise_logs while set_logs still pointed at it would cascade and delete
-- every set ever logged. So set_logs is rebuilt too, pointing at the *new* table, and the old
-- parent is only dropped once nothing references it. The final renames carry the reference
-- along (ALTER TABLE ... RENAME updates foreign keys that name the table).

CREATE TABLE exercise_logs_new (
  id          TEXT PRIMARY KEY,
  workout_id  TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES plan_exercises(id),
  weight      REAL,
  prev_weight REAL,
  feeling     TEXT NOT NULL DEFAULT 'normal' CHECK (feeling IN ('light', 'normal', 'heavy')),
  drop_weight REAL,
  drop_reps   INTEGER,
  saved_at    TEXT NOT NULL,
  UNIQUE (workout_id, exercise_id)
);
INSERT INTO exercise_logs_new (id, workout_id, exercise_id, weight, prev_weight, feeling, drop_weight, drop_reps, saved_at)
SELECT id, workout_id, exercise_id, weight, prev_weight, COALESCE(feeling, 'normal'), drop_weight, drop_reps, saved_at
FROM exercise_logs;

CREATE TABLE set_logs_new (
  exercise_log_id TEXT NOT NULL REFERENCES exercise_logs_new(id) ON DELETE CASCADE,
  idx             INTEGER NOT NULL,
  weight          REAL,
  reps            INTEGER,
  distance_m      REAL,
  PRIMARY KEY (exercise_log_id, idx)
);
INSERT INTO set_logs_new (exercise_log_id, idx, weight, reps, distance_m)
SELECT exercise_log_id, idx, weight, reps, distance_m FROM set_logs;

-- Child first: nothing references set_logs. Then the old parent, which by now nothing references.
DROP TABLE set_logs;
DROP TABLE exercise_logs;

ALTER TABLE exercise_logs_new RENAME TO exercise_logs;
ALTER TABLE set_logs_new RENAME TO set_logs;
CREATE INDEX exercise_logs_exercise ON exercise_logs (exercise_id);
