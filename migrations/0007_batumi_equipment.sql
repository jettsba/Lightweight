-- First guess at the equipment marker for Batumi's exercises, so the cards show it from day one.
-- A guess the owner corrects in the editor: loaded per side, plate-loaded or a leg press → plates;
-- anything on a cable, rope or pushdown → cable. Exercises already marked are left alone, and only
-- Batumi is touched: everyone else's plans are theirs to mark.
UPDATE plan_exercises SET equipment = 'cable'
  WHERE equipment IS NULL
    AND day_id IN (SELECT id FROM plan_days WHERE plan_id IN ('batumi', 'batumi2'))
    AND (lower(name_en) LIKE '%cable%' OR lower(name_en) LIKE '%rope%' OR lower(name_en) LIKE '%pushdown%');
UPDATE plan_exercises SET equipment = 'plates'
  WHERE equipment IS NULL
    AND day_id IN (SELECT id FROM plan_days WHERE plan_id IN ('batumi', 'batumi2'))
    AND (load_mode = 'per_side' OR lower(name_en) LIKE '%plate-loaded%' OR lower(name_en) LIKE '%leg press%');
