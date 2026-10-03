-- Plans become editable, personal and static. See docs/EDITOR.md §2.
--
-- No table is rebuilt (0005's lesson: under foreign_keys = ON a rebuild cascades or fails), so
-- every change is ADD COLUMN plus a backfill. Columns the engine stops reading stay where they
-- are: plans.is_active, plans.deload_weeks, plan_exercises.week_from / week_to / replaces /
-- rpt_rule / target_distance.

-- Plans belong to someone; the active plan is per person.
ALTER TABLE plans ADD COLUMN user_id        TEXT REFERENCES users(id);
ALTER TABLE plans ADD COLUMN description    TEXT NOT NULL DEFAULT '';
ALTER TABLE plans ADD COLUMN is_public      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE plans ADD COLUMN share_code     TEXT;
ALTER TABLE plans ADD COLUMN share_weights  INTEGER NOT NULL DEFAULT 0;
ALTER TABLE plans ADD COLUMN source_plan_id TEXT;
ALTER TABLE plans ADD COLUMN archived_at    TEXT;
CREATE UNIQUE INDEX plans_share_code ON plans (share_code) WHERE share_code IS NOT NULL;
CREATE INDEX plans_user ON plans (user_id, archived_at);
ALTER TABLE users ADD COLUMN active_plan_id TEXT REFERENCES plans(id);

-- Soft delete for anything a log still points at.
ALTER TABLE plan_days      ADD COLUMN archived_at TEXT;
ALTER TABLE plan_exercises ADD COLUMN archived_at TEXT;

-- Editor fields.
ALTER TABLE plan_exercises ADD COLUMN name_key  TEXT;
ALTER TABLE plan_exercises ADD COLUMN measure   TEXT NOT NULL DEFAULT 'reps' CHECK (measure IN ('reps', 'm', 's'));
ALTER TABLE plan_exercises ADD COLUMN equipment TEXT CHECK (equipment IN ('plates', 'cable'));
ALTER TABLE plan_exercises ADD COLUMN rpt_mode  TEXT CHECK (rpt_mode IN ('pct', 'kg'));
ALTER TABLE plan_exercises ADD COLUMN rpt_value REAL;
ALTER TABLE plan_exercises ADD COLUMN tips      TEXT NOT NULL DEFAULT '';

-- Logs carry their own copy of what they were, so editing or deleting a plan never rewrites them.
ALTER TABLE workouts      ADD COLUMN plan_name  TEXT;
ALTER TABLE workouts      ADD COLUMN day_title  TEXT;
ALTER TABLE exercise_logs ADD COLUMN name       TEXT;
ALTER TABLE exercise_logs ADD COLUMN name_key   TEXT;
ALTER TABLE exercise_logs ADD COLUMN slot       TEXT;
ALTER TABLE exercise_logs ADD COLUMN scheme     TEXT;
ALTER TABLE exercise_logs ADD COLUMN measure    TEXT;
ALTER TABLE exercise_logs ADD COLUMN load_mode  TEXT;
ALTER TABLE exercise_logs ADD COLUMN rep_ranges TEXT;
ALTER TABLE set_logs      ADD COLUMN seconds    INTEGER;
CREATE INDEX exercise_logs_name ON exercise_logs (name_key);

-- Snapshots first, from the rows as they are now. lower() folds ASCII only; every name in the
-- database today is ASCII (tests/migrate.test.ts holds that), and from here on the API writes keys.
UPDATE workouts SET
  plan_name = (SELECT name  FROM plans p     WHERE p.id = workouts.plan_id),
  day_title = (SELECT title FROM plan_days d WHERE d.plan_id = workouts.plan_id AND d.code = workouts.day_code);
UPDATE exercise_logs SET (name, name_key, slot, scheme, measure, load_mode, rep_ranges) = (
  SELECT name_en, lower(trim(name_en)), slot,
         CASE scheme WHEN 'distance' THEN 'double' ELSE scheme END,
         CASE scheme WHEN 'distance' THEN 'm'      ELSE 'reps'  END,
         load_mode,
         CASE scheme WHEN 'distance' THEN printf('[[%g,%g]]', target_distance, target_distance) ELSE rep_ranges END
  FROM plan_exercises p WHERE p.id = exercise_logs.exercise_id);

-- Distance is double progression counted in metres: the same rule against the same 40 m.
UPDATE plan_exercises SET rep_ranges = printf('[[%g,%g]]', target_distance, target_distance)
  WHERE scheme = 'distance' AND target_distance IS NOT NULL;
UPDATE plan_exercises SET scheme = 'double', measure = 'm' WHERE scheme = 'distance';
-- RPT rules become a mode and a value, with the same numbers.
UPDATE plan_exercises SET rpt_mode = 'pct', rpt_value = 10 WHERE rpt_rule = 'pct';
UPDATE plan_exercises SET rpt_mode = 'kg',  rpt_value = 5  WHERE rpt_rule = 'minus5';
UPDATE plan_exercises SET name_key = lower(trim(name_en));

-- Ownership. Batumi is the owner's; nobody else has an active plan until they make one.
UPDATE plans SET user_id = 'u1', deload_weeks = '[]' WHERE id = 'batumi' AND EXISTS (SELECT 1 FROM users WHERE id = 'u1');
UPDATE users SET active_plan_id = 'batumi' WHERE id = 'u1' AND EXISTS (SELECT 1 FROM plans WHERE id = 'batumi');

-- Blocks are gone. Batumi's halves become two plain plans on the owner's account: Block 1 is what
-- weeks 1–6 train and stays active, Block 2 is what weeks 7–12 train; the owner switches at week 7.
UPDATE plans SET name = 'Batumi · Block 1', weeks = 6 WHERE id = 'batumi';
INSERT INTO plans (id, name, start_date, weeks, deload_weeks, is_active, user_id)
  SELECT 'batumi2', 'Batumi · Block 2', start_date, 6, '[]', 0, user_id FROM plans WHERE id = 'batumi';
INSERT INTO plan_days (id, plan_id, code, title, position)
  SELECT replace(id, 'batumi.', 'batumi2.'), 'batumi2', code, title, position
  FROM plan_days WHERE plan_id = 'batumi';
INSERT INTO plan_exercises (id, day_id, position, slot, superset_group, role, name_en, name_ru, scheme, sets,
  rep_ranges, load_mode, step, rpt_rule, has_drop, initial_weight, target_distance, name_key, measure, rpt_mode, rpt_value)
  SELECT replace(id, 'batumi.', 'batumi2.'), replace(day_id, 'batumi.', 'batumi2.'), position, slot,
         replace(superset_group, 'batumi.', 'batumi2.'), role, name_en, name_ru, scheme, sets,
         rep_ranges, load_mode, step, rpt_rule, has_drop,
         -- A start weight beats history by name, so the lifts Block 1 already trains carry none:
         -- Block 2 picks them up where Block 1 left them.
         CASE WHEN week_from = 1 THEN NULL ELSE initial_weight END,
         target_distance, name_key, measure, rpt_mode, rpt_value
  FROM plan_exercises WHERE day_id IN (SELECT id FROM plan_days WHERE plan_id = 'batumi') AND week_to >= 12;
-- Block 1 keeps the rows that start in week 1. Block 2's replacements have no logs before week 7;
-- any that somehow do are archived rather than deleted.
UPDATE plan_exercises SET archived_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE day_id IN (SELECT id FROM plan_days WHERE plan_id = 'batumi') AND week_from > 1
    AND id IN (SELECT exercise_id FROM exercise_logs);
DELETE FROM plan_exercises
  WHERE day_id IN (SELECT id FROM plan_days WHERE plan_id = 'batumi') AND week_from > 1
    AND id NOT IN (SELECT exercise_id FROM exercise_logs);
