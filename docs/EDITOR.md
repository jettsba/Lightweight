# Plan editor — implementation spec

Executable spec for the plan editor, written to be implemented from top to bottom. Revision 2:
the owner's answers to revision 1 are folded in (§1). Approved; nothing is open.

---

## 0. What exists today, and why the editor cannot start with UI

1. **History is keyed by the plan row.** `exercise_logs.exercise_id → plan_exercises(id)` (no
   ON DELETE), and the logs screen takes names, load mode and scheme from the *current* plan
   row. Rename an exercise and every old log is renamed with it; delete it and the delete fails.
2. **Plans have no owner.** No `plans.user_id`; the active plan is one global flag
   (`plans.is_active`). Every account trains on the owner's Batumi block with his start date.
3. **No plan = broken app.** `GET /api/bootstrap` throws `500 no_plan`; a new account sees
   "Can't reach the gym log".
4. **Weeks drive the program.** Block swaps (`week_from/week_to/replaces`), deload weeks
   (`deload_weeks`, −10 %, 2 sets, no drop) and the wrap in `programWeek`.
5. **`nextDay` knows Batumi's weekdays** (`{2: 0, 4: 1, 6: 2}` — Tue/Thu/Sat).
6. **RPT back-off is two hard-coded rules**: `pct` = −10 % per set, `minus5` = −5 kg per set.
7. **Distance is a scheme of its own**, and there is nothing for time.

Phase 0 fixes all of this; the only visible change is the welcome screen.

---

## 1. Decisions (owner's answers, revision 2)

| # | Question | Decision |
|---|---|---|
| D1 | How a card finds "last time" | **Self-contained logs + name lookup** (§3.2). No movement library. |
| D2 | Editing a plan during a running workout | **Blocked**: "Finish or stop the workout first" |
| D3 | Shared plan carries start weights | **Checkbox on publish**, "Include start weights", off by default |
| D4 | Equipment icon | **Background marker, top-right**, replacing the watermark numeral (§8.1) |
| D5 | Time-based sets | **In v1.** Each exercise counts reps, metres or time |
| D6 | Limits | **7 days** (A–G), **3 exercises per superset**; the superset card scrolls, nothing is squeezed |
| D7 | Blocks, deloads, start date | **Gone.** A plan is static; the week number is a statistic only |
| D8 | Weekday per day | **No.** Home pre-selects the next day by rotation; the A/B/C picker stays |
| D9 | Ownership | `plans.user_id` (an id, never an email) + **private / public** |
| D10 | Share code | **7 random digits** (`1982731`), made on first publish, kept across off/on |
| D11 | Share link | Opens in the browser → sign-in if needed → preview → **Add** |
| D12 | Importing the same plan twice | "You already have this plan. Update it to the latest version?" |
| D13 | Day letters after a delete | Letters are positions and shift; **old logs keep what they were** |
| D14 | Exercise sheet | **One scroll** with group headings; Save pinned outside the scroll |
| D15 | Superset divider | Neutral line + bone bracket, not red dashes |
| D16 | Info button | **(i)** after the name → info sheet: photo, tips, *Technique* (§8.2) |
| D17 | Batumi's second half | **Split** into two plain plans on the owner's account, *Block 1* (active) and *Block 2* (§2.3) |
| D18 | Photo shape | **1:1 square**, centre-cropped on the phone |

---

## 2. Data model

**Hard rule, learned in 0005:** no table rebuilds. `ADD COLUMN` + backfill, or new tables.
Dead columns (`plans.is_active`, `week_from`, `week_to`, `replaces`, `rpt_rule`,
`target_distance`, `deload_weeks`) stay in the schema and are never read again.

### 2.1 Migration `0006_plan_editor.sql` (Phase 0)

```sql
-- Plans belong to someone; the active plan is per person.
ALTER TABLE plans ADD COLUMN user_id        TEXT REFERENCES users(id);
ALTER TABLE plans ADD COLUMN description    TEXT NOT NULL DEFAULT '';
ALTER TABLE plans ADD COLUMN is_public      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE plans ADD COLUMN share_code     TEXT;     -- 7 digits; made on first publish, then kept
ALTER TABLE plans ADD COLUMN share_weights  INTEGER NOT NULL DEFAULT 0;
ALTER TABLE plans ADD COLUMN source_plan_id TEXT;     -- what it was imported from; no FK, the source may go
ALTER TABLE plans ADD COLUMN archived_at    TEXT;
CREATE UNIQUE INDEX plans_share_code ON plans (share_code) WHERE share_code IS NOT NULL;
CREATE INDEX plans_user ON plans (user_id, archived_at);
ALTER TABLE users ADD COLUMN active_plan_id TEXT REFERENCES plans(id);

-- Soft delete for anything a log still points at.
ALTER TABLE plan_days      ADD COLUMN archived_at TEXT;
ALTER TABLE plan_exercises ADD COLUMN archived_at TEXT;

-- Editor fields.
ALTER TABLE plan_exercises ADD COLUMN name_key  TEXT;  -- normalised name, see §3.2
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
```

### 2.2 Backfill (same file)

```sql
-- Snapshots first, from the rows as they are now.
UPDATE workouts SET
  plan_name = (SELECT name  FROM plans p     WHERE p.id = workouts.plan_id),
  day_title = (SELECT title FROM plan_days d WHERE d.plan_id = workouts.plan_id AND d.code = workouts.day_code);
UPDATE exercise_logs SET (name, name_key, slot, scheme, measure, load_mode, rep_ranges) = (
  SELECT name_en, lower(trim(name_en)), slot,
         CASE scheme WHEN 'distance' THEN 'double' ELSE scheme END,
         CASE scheme WHEN 'distance' THEN 'm'      ELSE 'reps'  END,
         load_mode, rep_ranges
  FROM plan_exercises p WHERE p.id = exercise_logs.exercise_id);

-- Distance is double progression counted in metres: same rule, same 40 m range.
UPDATE plan_exercises SET scheme = 'double', measure = 'm' WHERE scheme = 'distance';
-- RPT rules become a mode and a value, same numbers.
UPDATE plan_exercises SET rpt_mode = 'pct', rpt_value = 10 WHERE rpt_rule = 'pct';
UPDATE plan_exercises SET rpt_mode = 'kg',  rpt_value = 5  WHERE rpt_rule = 'minus5';
UPDATE plan_exercises SET name_key = lower(trim(name_en));

-- Ownership. Batumi is the owner's; nobody else has an active plan until they make one.
UPDATE plans SET user_id = 'u1', deload_weeks = '[]' WHERE id = 'batumi';
UPDATE users SET active_plan_id = 'batumi' WHERE id = 'u1';
```

`lower()` is safe here only because every existing name is ASCII (the harness asserts the JS
key equals the SQL key for every row). From now on keys are written by the API (§3.2).

### 2.3 Batumi without blocks — D17

Weeks 7–12 swap 15 of Batumi's 28 slots. Default: split it into two ordinary plans, so nothing
is lost and the engine has no blocks.

```sql
UPDATE plans SET name = 'Batumi · Block 1', weeks = 6 WHERE id = 'batumi';
INSERT INTO plans (id, name, start_date, weeks, deload_weeks, is_active, user_id)
  SELECT 'batumi2', 'Batumi · Block 2', start_date, 6, '[]', 0, 'u1' FROM plans WHERE id = 'batumi';
INSERT INTO plan_days (id, plan_id, code, title, position)
  SELECT replace(id, 'batumi.', 'batumi2.'), 'batumi2', code, title, position
  FROM plan_days WHERE plan_id = 'batumi';
-- Block 2 trains every row that runs to week 12 (the unchanged ones and the replacements).
INSERT INTO plan_exercises (id, day_id, position, slot, superset_group, role, name_en, name_ru,
  scheme, sets, rep_ranges, load_mode, step, has_drop, initial_weight, name_key, measure, rpt_mode, rpt_value)
  SELECT replace(id, 'batumi.', 'batumi2.'), replace(day_id, 'batumi.', 'batumi2.'), position, slot,
         replace(superset_group, 'batumi.', 'batumi2.'), role, name_en, name_ru,
         scheme, sets, rep_ranges, load_mode, step, has_drop, initial_weight, name_key, measure, rpt_mode, rpt_value
  FROM plan_exercises WHERE day_id LIKE 'batumi.%' AND week_to >= 12;
-- Block 1 keeps the rows that start in week 1. Replacement rows have no logs before week 7;
-- any that somehow do are archived instead of deleted.
UPDATE plan_exercises SET archived_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE day_id LIKE 'batumi.%' AND week_from > 1 AND id IN (SELECT exercise_id FROM exercise_logs);
DELETE FROM plan_exercises
  WHERE day_id LIKE 'batumi.%' AND week_from > 1 AND id NOT IN (SELECT exercise_id FROM exercise_logs);
```

Block 2's rows with history in Block 1 (bench, RDL, farmer's walk…) carry it over by name
(§3.2).

### 2.4 Migration `0008_media.sql` (Phase 5)

(`0007_batumi_equipment.sql` shipped in Phase 3: a first guess at Batumi's equipment markers.)

```sql
CREATE TABLE media (
  id         TEXT PRIMARY KEY,                 -- sha256 of the bytes: one photo stored once
  user_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  mime       TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/webp')),
  bytes      INTEGER NOT NULL,
  data       BLOB NOT NULL,
  created_at TEXT NOT NULL
);
ALTER TABLE plan_exercises ADD COLUMN photo_id TEXT REFERENCES media(id);
```

In SQLite, not on disk: the nightly backup already covers it, a delete is one statement, and
there is no path handling.

**Verify each migration** on a copy with real data (the 0005 harness): log and set counts
unchanged, every snapshot column non-null, `foreign_key_check` empty, `integrity_check` ok.

---

## 3. Engine (Phase 0, no UI)

### 3.1 Static plans
- `ExerciseDef`: `nameEn → name`, `nameRu → subtitle` (renamed; the compiler finds every use),
  plus `nameKey`, `measure: 'reps' | 'm' | 's'`, `equipment`, `tips`,
  `rpt: { mode: 'pct' | 'kg'; value: number } | null` (replaces `rptRule`). `weekFrom`,
  `weekTo`, `replaces`, `targetDistance` leave the type.
- `exercisesFor` drops the week filter. `isDeload`, `programWeek`, the `deload` parameters of
  `setsFor` / `suggest` / `setWeights` / `ExerciseCard` go.
- **Week number** = calendar weeks since `plans.start_date`. `start_date` is set to today when
  the plan is created and reset to today when its first workout starts (nobody types it).
  `plans.weeks` = optional length, 0 = none: Home shows *Week 3 of 6*; past the end *Week 7 ·
  plan complete*, and the count goes on.
- `nextDay`: the day after the last one logged on this plan, wrapping; else the first. The
  weekday table goes. The A/B/C picker on Home stays the way to pick another.
- RPT `setWeights`: `pct` → `roundTo(top × (1 − value/100 × i), step)`; `kg` →
  `max(0, roundTo(top − value × i, 0.5))`. **Regression test:** byte-identical to the old rules
  for every Batumi RPT exercise, top weights 0–200.
- Roles: `warmup`, `anchor`, `base`, `isolation`, `finisher`. *Second base* is gone (0014 makes
  every row that had it a `base`): it said nothing a base exercise does not.
- `measure`: `setValue` reads `reps`, `distance_m` or `seconds`; ranges mean reps, metres or
  seconds; progression is unchanged (every set at the top of the range → one step up). Volume
  counts reps only. RPT requires `reps`.

### 3.2 Finding "last time"
`nameKey(name) = name.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim()`,
computed in JS (SQLite's `lower()` does not fold Cyrillic).

Progress belongs to the plan it was made on. For a card, in order:
1. the last log of **this plan exercise** (`exercise_id = def.id`) — two "Pull-up" rows in one
   plan, heavy and light, never feed each other;
2. else the plan's **start weight**, if set;
3. else "find your working weight".

Nothing crosses plans: the same bench press in two plans keeps two sets of weights, and a new plan
starts clean. *Duplicate* is the bridge — the copy's start weight for an exercise trained on the
original is the last weight it was trained with, after which the copy goes on by itself.

### 3.3 Self-contained logs
- Starting a workout writes `plan_name` and `day_title`; saving an exercise writes the snapshot
  columns of §2.1.
- Logs, charts and export read the snapshots, never the plan. The Progress panel reads one plan at
  a time (the one trained last opens); **All plans** merges exercises across plans by `name_key`
  and `load_mode` into one button and one line. Export gains a `plan` column.

### 3.4 Accounts and bootstrap
- `activePlanId(db, userId)` reads `users.active_plan_id`, ignoring archived plans.
- `bootstrap` returns `plan: null` instead of 500; `Bootstrap.plan` becomes nullable; Home shows
  the welcome screen (§7.1); Logs and Body keep working; Start is unavailable.
- `deleteAccount`: clear `active_plan_id`, delete the user's workouts, then their plans (a plan
  another account has workouts on is archived with `user_id = NULL` instead).

---

## 4. The plan document (client ⇄ server)

One shape for create, edit, preview and import:

```ts
interface PlanDoc {
  id?: string;
  name: string;                    // 1–60
  description: string;             // 0–140; second line in the plans list
  weeks: number | null;            // optional length, display only
  days: DayDoc[];                  // 1–7; order = letters A, B, C…
}
interface DayDoc {
  id?: string;
  title: string;                   // 1–40, "Back + hinge"
  items: ExerciseDoc[];            // ≥1; order = slot order; consecutive equal `group` = superset
}
interface ExerciseDoc {
  id?: string;
  name: string;                    // 1–60, required
  subtitle: string;                // 0–80
  scheme: 'double' | 'rpt';
  measure: 'reps' | 'm' | 's';     // rpt ⇒ reps
  role: 'warmup' | 'anchor' | 'base' | 'isolation' | 'finisher';
  sets: number;                    // 1–10
  ranges: [number, number][];      // double: one pair; rpt: one per set; [0, 0] = to failure
  initialWeight: number | null;    // kg; entered in the active unit
  load: 'total' | 'per_side' | 'added' | 'bodyweight';
  equipment: 'plates' | 'cable' | null;
  step: number;                    // kg; entered in the active unit
  rpt: { mode: 'pct' | 'kg'; value: number } | null;
  hasDrop: boolean;
  tips: string;                    // 0–500
  photoId: string | null;          // Phase 5
  group: string | null;            // client-local superset id; server regenerates
}
```

**`validatePlan(doc): Issue[]`** in `shared/plan.ts`, used by the editor inline and by the server
as the gate. Each issue names its field path, so the editor can scroll to it. Rules: the limits
above; every range `1 ≤ lo ≤ hi ≤ 1000` (seconds and metres need room) or `[0, 0]`, which is the
one pair that means no target: the set is taken to failure, shown as ∞, and the weight then moves
on the Light / Heavy mark alone; RPT needs ≥2 sets, one
range per set, `measure = 'reps'`; `step > 0` unless bodyweight; `rpt.value` 1–50 % or
0.5–50 kg; superset members consecutive, 2–3 of them.

---

## 5. API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/plans` | own, unarchived: id, name, description, days, weeks, active, public |
| GET | `/api/plans/:id` | full `PlanDoc` |
| POST | `/api/plans` | create → id; the first plan becomes active |
| PUT | `/api/plans/:id` | replace with doc, one transaction (§6) |
| POST | `/api/plans/:id/activate` | `users.active_plan_id` |
| POST | `/api/plans/:id/duplicate` | own copy, "Name (copy)", inactive |
| DELETE | `/api/plans/:id` | delete if no workouts, else archive; if active, active → null |
| POST | `/api/plans/:id/publish` | `{ weights: boolean }` → `{ code, url }`; makes the code if missing |
| POST | `/api/plans/:id/unpublish` | `is_public = 0`; the code is kept for next time |
| GET | `/api/shared/:code` | **public**, rate-limited per IP; preview doc; 404 for private *and* unknown, same body |
| POST | `/api/shared/:code/import` | `{ replace?: boolean }` → new id; `409 already_imported` + existing id; `409 own_plan` |
| GET | `/api/exercise-names` | the caller's distinct names from plans and logs, for autocomplete |

Every route scoped by owner; a plan that is not yours is 404, never 403.

**Preview payload:** the doc minus `initialWeight` unless `share_weights`; plus the author's
profile name if set. Never an email, history, or anything from the profile beyond the name.

---

## 6. Saving: the diff, in one transaction

`PUT /api/plans/:id` with a validated doc:

1. **Lock:** an active workout on this plan → `409 workout_active` (D2).
2. **Days** by id: new → insert; missing → delete with their exercises, except that a day with
   any logged exercise is archived and its code moved off the alphabet (`'~' || id`).
   Letters are recomputed from order, through temporary codes because of
   `UNIQUE (plan_id, code)`. **Workouts are not touched** (D13): an old workout still says
   *C · Legs*.
3. **Exercises** by id: update in place (rename included — `name_key` is rewritten, slot
   history survives through the id). Missing → delete if never logged, else archive.
4. **Supersets and slots** are derived from order: top level 1, 2, 3…, group members a, b, c.
   The server regenerates group ids. (Batumi's "2+" becomes "2b" on its first save.)
5. Positions rewritten.

The editor keeps the doc as a local draft (in `localStorage` too) and sends it once, on
**Save**. No per-field autosave: a half-edited plan must never reach the workout screen.

Import with `replace: true` runs the same diff against the importer's copy, matching exercises
by day position and `name_key`, so unchanged exercises keep their ids and slot history.

---

## 7. Screens

### 7.1 Welcome (Home, no plan)
*Welcome!* · one line: create your first plan to start · two buttons: **Create a plan**
(straight into the editor), **Enter a code**. No template is created behind the person's back.

### 7.2 Plans list (`/plans`)
Each plan: name, description (second line), meta (*Active · 3 days · 6 weeks · Public*).
Buttons: **Edit**, **Share**, and **Make active** on the others. *Duplicate* and *Delete plan*
(two-tap) sit at the bottom of the editor. *Duplicate* is how a "block 2" is made now: copy,
swap a few exercises, switch when ready. Bottom of the list: **New plan**, **Enter a code**.

### 7.3 Editor (`/plans/new`, `/plans/:id/edit`) — one vertical page
```
[ Plan name ]
[ Description ]
[ Length, weeks (optional) ]
─────────────────────────────
[ A ×] [ B ×] [ C ×] [ + ]          ← day tabs; × = two-tap delete; + adds the next letter (≤ G)
[ Day title: Back + hinge ]
┌ 1  Bench press           RPT 3 × 4–6 / 6–8 / 8–10 ┐  ↑ ↓
└──────────────────────────────────────────────────┘
          ⛓ link                                      ← neutral dashed gap, link in the middle
┌ Superset ─────────────────────────────────────────┐
│ 5a Seated leg curl        3 × 10–12               │  ↑ ↓
│          ⛓̸ unlink                                 │
│ 5b Lateral raise machine  3 × 12–20  · drop       │  ↑ ↓
└───────────────────────────────────────────────────┘
[        + Add exercise        ]
─────────────────────────────
[            Save plan            ]   ← pinned; dimmed until valid
Duplicate · Delete plan
```
- **Reorder:** ↑/↓, no drag. Inside a superset they move within it; a top-level card moving
  past a superset jumps the whole superset. Leaving a superset is *unlink*, never a move.
- **Link/unlink:** link card+card → superset; superset+card → adds it (≤ 3). Inside a superset
  the gap holds *unlink*, which splits the group there.
- **Colour:** gaps and links in the line colour, the superset a bone bracket (D15).
- **Invalid Save:** looks dimmed but stays tappable; a tap scrolls to the first issue and frames
  that field red ("red frame = look here"). A dead button that does not say why is worse.

### 7.4 Exercise sheet (bottom sheet, full height; add and edit) — one scroll (D14)
Group headings, Save pinned under the scroll, same dimmed-but-tappable rule.

**Main**
1. **Name*** — autocomplete from `/api/exercise-names`.
2. Subtitle — the second line (Batumi's Russian names live here).
3. **Type*** — Double progression · RPT.
4. **Counts*** — Reps · Metres · Time (RPT: reps only).
5. Role — Main / Base / Secondary / Isolation / Finisher (default Base; the first exercise of a
   day suggests Main).
6. **Sets*** — stepper 1–10.
7. **Range*** — one for Double; one per set for RPT, prefilled +2 per back-off (4–6 → 6–8 →
   8–10). Time takes `90` or `1:30`.
8. Start weight — optional; empty = "find your working weight" (or history by name, §3.2).
9. Weight counted as — total / per side / added to bodyweight / bodyweight only.

**More**
10. Equipment — none / plates / cable.
11. Weight step — default 2.5 kg, or 5 lb for imperial users (stored as kg; clean 5 lb jumps).
12. RPT back-off — −10 % per set by default; % or kg. Disabled unless RPT.
13. Drop set on the last set (−30 %, to failure).

**Info**
14. Photo (Phase 5).
15. Tips — free text, ≤ 500.

*Delete exercise* (two-tap) at the end of the scroll. Progression rules are not editable: the
type chooses the rule.

### 7.5 Share sheet
Toggle **Public**. On: the code large, **Copy link**, **Share** (`navigator.share` → the iOS
share sheet), checkbox **Include start weights** (off). Off: "Only you can see this plan".

### 7.6 `/p/:code`
Read-only preview (name, author name if set, description, days, exercises) and **Add**. Signed
out: the code waits in `sessionStorage` through sign-in, then the preview comes back. Already
imported: **Update to the latest version** / Cancel. Own plan: "This is your plan" → open it.

---

## 8. Workout card (Phase 3)

### 8.1 Equipment marker (D4)
- Remove the watermark numeral (`.wm`, anchor/base only), the name's `padding-right: 74px` that
  made room for it, and `.full .c-en { max-width: 250px }`. The name runs to the card's edge.
- The marker sits top-right, bleeding off the edge as the numeral did, behind the name
  (`z-index: -1`; the card already isolates). The name may run over it.
- Rendered as a **mask**: only the PNG's alpha is used, the colour is a token and the opacity
  one variable, so the red is exactly Press Red (the drawings are pure `#fc0101`) and the
  strength is tunable.
- **Assets** (`scripts/dither/build_equipment.py` → `src/assets/equip/`): from the author's
  `public/icons/icon_plate.png` / `icon_cable.png` (1022 × 822, palette + alpha), two variants
  for a side-by-side look on a phone:
  1. the author's grain, alpha only, ~400 px wide (3× of ~130 pt), target ≤ 15 KB;
  2. re-screened to one bit by `dither.py` `stipple`, like the kettlebell, target ≤ 6 KB.
  The cable drawing is already composed for the corner (content in the right half, the upright
  on the right edge); the plate fills its canvas and gets cropped to match the cable's weight.
- Red on every other card may compete with the red action buttons; the comparison includes a
  bone version. The owner picks from a phone screenshot.
- The anchor keeps its emphasis through the red slot number (`.role-anchor .c-no`).
- `PROVENANCE.md`: both drawings are by the project's author, by hand.

### 8.2 Info button and sheet (D16)
- **Copy:** double-tapping the name still copies it; the check mark that slides out of the last
  word (`.c-en .copied` and its CSS) goes, replaced by a toast *Copied* (the toaster is already
  top-center).
- **(i)** — a small glyph right after the last word of the name, ~0.42 em, with a 44 × 44 hit
  area. Its own handler stops the name's double-tap counter.
- **Sheet:** name and subtitle, the photo if any, tips, and **Technique** →
  `https://www.google.com/search?udm=2&q=` + name + (`техника выполнения` if the name has
  Cyrillic, else `exercise form`). It opens in Safari; the workout draft lives in
  `localStorage` (`src/lib/draft.ts`), so nothing is lost if iOS unloads the app meanwhile.
  Optional: a second button *Video* → YouTube search.

---

## 9. Sharing (Phase 4)

- `share_code`: 7 random digits, 1000000–9999999, unique, made on first publish and kept
  through unpublish → publish, so a coach's link keeps working. Not the plan id.
- Private and unknown codes give the same 404 (D9) — a private plan cannot be found by trying
  codes. The public lookup goes through the existing rate limiter.
- Link: `https://app.lightweight.lol/p/1982731`. On iPhone it opens **Safari**, which has its own
  sign-in, separate from the home-screen app: one email code there, after which the plan is on
  the account and the app shows it. The in-app **Enter a code** field (numeric keypad) skips the
  detour. A native app can take the link over later.
- Import = an independent copy owned by the importer, `source_plan_id` set; tips and photos
  travel always; start weights only with the checkbox. Duplicate detection = same
  `source_plan_id` among the importer's unarchived plans.
- The link is live (the preview shows the plan as it is now); each import is a snapshot.

---

## 10. Photos (Phase 5)

- Sheet → Info → **Add photo**: `<input type="file" accept="image/*">` (iOS offers camera or
  library).
- Client: decode, **crop to a centred 1:1 square** (owner's call: every photo is square), scale to
  1200 × 1200, re-encode JPEG q≈0.82 in a canvas. That also **strips EXIF, GPS included**: a
  public plan would otherwise publish the gym's location.
- `POST /api/media` (raw body ≤ 1.5 MB, magic bytes JPEG/WebP) → sha256 id. `GET /api/media/:id`,
  signed-in only, `Cache-Control: private, max-age=31536000, immutable`, `nosniff`.
- One photo per exercise. An import shares the media row; nothing is copied.
- Garbage collection: after a plan save or delete, media referenced by no `plan_exercises` row
  is deleted.
- Hint under the button: the photo goes with the plan if it is public; keep people out of frame.

---

## 11. Order of work

Each phase ends green — `tsc -b`, tests, smoke — and ships on its own.

0. **Model & engine.** 0006 + harness on a data copy; §3; RPT regression test; welcome screen;
   per-user active plan; self-contained logs; reps/metres/seconds. *Back up the server first.*
1. **Plans list.** Edit (stub until 2) / Share (stub until 4) / Make active; New plan; welcome
   buttons.
2. **Editor.** Doc + local draft, plan fields, day tabs, exercise sheet (tips included),
   link/unlink, reorder, validation, save diff and lock, duplicate, delete. Card input for
   metres and time (`1:30`).
3. **Card.** Equipment marker (both asset variants, owner picks), watermark removal, (i) and
   the info sheet, copy toast.
4. **Sharing.** Publish/unpublish, codes, preview endpoint, `/p/:code`, sign-in handoff,
   import, duplicates, the weights checkbox.
5. **Photos.** 0007, upload, sheet, GC.

Later: a stopwatch for timed sets, a YouTube button, reminders on training days, templates.

## 12. Tests

- Migration harness: counts unchanged; snapshots non-null; JS `nameKey` = SQL key for every
  existing name; Block 1 = rows with `week_from = 1`, Block 2 = rows with `week_to ≥ 12`;
  FK and integrity checks.
- RPT equivalence over all Batumi RPT exercises.
- History order (§3.2): slot → start weight → nothing; no log from another plan is ever read.
- `validatePlan`: a table of good and bad docs.
- Diff: rename keeps slot history; removing a logged exercise archives it; deleting day B
  re-letters C → B in `plan_days` only, old workouts still say C with the old title; superset
  slots regenerate.
- `nextDay` rotation; week number and the start-date reset on the first workout.
- Measure: `"1:30"` and `"90"` → 90 s; ranges in metres and seconds evaluate like reps.
- Sharing: private and unknown → identical 404; import twice → `already_imported`; replace
  keeps unchanged ids; weights stripped unless the checkbox.
- Smoke: create a plan via API, train it, rename an exercise, history still there; publish,
  import as a second account, the copy is independent; editing during a workout → 409.

## 13. Traps

- **No rebuilds** of `plan_exercises` / `exercise_logs` (0005: cascade under FK ON).
- **SQLite `lower()` folds ASCII only.** Keys are made in JS; the migration's SQL key is valid
  only for today's all-ASCII names.
- **Name history needs the same load mode and measure**, or 20 kg per side reads as 20 kg total.
- **`UNIQUE (plan_id, code)`** while re-lettering: temporary codes; an archived day gives its
  letter up.
- **`boot.plan` becomes nullable**: every `boot.plan!` is a crash on the welcome screen.
- **Account deletion** must remove the user's plans now (no cascade on `plans.user_id`).
- **iOS links open Safari**, with a separate sign-in. Never promise "opens the app".
- **Public means public:** tips and photos always travel; start weights only when ticked; no
  email anywhere; EXIF stripped before upload.
