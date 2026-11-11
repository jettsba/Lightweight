-- "Second base" goes: it said nothing a base exercise does not. Every row that had it becomes a
-- base, and the CHECK stops naming it. As in 0009, the column is swapped rather than the table
-- rebuilt (logs point at plan_exercises), and the UPDATE runs first so no row breaks the new CHECK.
UPDATE plan_exercises SET role = 'base' WHERE role = 'second';

ALTER TABLE plan_exercises ADD COLUMN role_v3 TEXT NOT NULL DEFAULT 'base'
  CHECK (role_v3 IN ('warmup', 'anchor', 'base', 'isolation', 'finisher'));
UPDATE plan_exercises SET role_v3 = role;
ALTER TABLE plan_exercises DROP COLUMN role;
ALTER TABLE plan_exercises RENAME COLUMN role_v3 TO role;
