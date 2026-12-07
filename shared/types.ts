export type Role = 'warmup' | 'anchor' | 'base' | 'isolation' | 'finisher';
export type Scheme = 'rpt' | 'double';
/** What the set counter counts: repetitions, metres (a loaded carry) or seconds (a hold). */
export type Measure = 'reps' | 'm' | 's';
export type Equipment = 'plates' | 'cable' | 'dumbbells';
/** RPT back-off from the top set: a percentage of it, or a fixed number of kilograms, per set. */
export interface RptBackoff {
  mode: 'pct' | 'kg';
  value: number;
}
export type LoadMode = 'total' | 'per_side' | 'added' | 'bodyweight';
/** How the exercise felt. 'normal' is what a log holds when neither Light nor Heavy was marked. */
export type Feeling = 'light' | 'normal' | 'heavy';
/** The two that are marked by hand; no mark means 'normal'. */
export type FeelingMark = Exclude<Feeling, 'normal'>;
/** A target range in the unit of `measure`. `[0, 0]` is the one special pair: no target at all,
 *  the set goes to failure (see `toFailure`). */
export type Range = readonly [lo: number, hi: number];

export interface ExerciseDef {
  id: string;
  dayCode: string;
  position: number;
  slot: string;
  group: string | null;
  role: Role;
  name: string;
  /** The second line under the name. */
  subtitle: string;
  /** `nameKey(name)`: how a log of this exercise is found from another plan. */
  nameKey: string;
  scheme: Scheme;
  measure: Measure;
  sets: number;
  /** One range per set for RPT; a single range applies to every set otherwise. In the unit of `measure`. */
  ranges: Range[];
  load: LoadMode;
  step: number;
  rpt: RptBackoff | null;
  hasDrop: boolean;
  initialWeight: number | null;
  equipment: Equipment | null;
  tips: string;
  /** A square photo of the machine or the set-up; `/api/media/:id`. */
  photoId: string | null;
  /** Planned rest between sets, in seconds; null = none set. The rest timer turns red at it. */
  rest: number | null;
}

export interface PlanDay {
  code: string;
  title: string;
  position: number;
}

export interface Plan {
  id: string;
  name: string;
  description: string;
  /** Week 1. Set when the plan is made and again when its first workout starts; nobody types it. */
  startDate: string;
  /** Planned length in weeks, for display only; 0 = open-ended. */
  weeks: number;
  days: PlanDay[];
  exercises: ExerciseDef[];
}

export interface SetEntry {
  idx: number;
  weight: number | null;
  reps: number | null;
  /** Metres. */
  distance: number | null;
  seconds: number | null;
}

/** What an exercise was when it was logged. A log keeps this, so renaming, changing or deleting
 *  the plan never rewrites history. */
export interface LogSnapshot {
  name: string;
  nameKey: string;
  slot: string;
  scheme: Scheme;
  measure: Measure;
  load: LoadMode;
  ranges: Range[];
}

export interface ExerciseLog {
  exerciseId: string;
  weight: number | null;
  prevWeight: number | null;
  feeling: Feeling;
  dropWeight: number | null;
  dropReps: number | null;
  sets: SetEntry[];
  savedAt: string;
  /** Null only for a log written by a server older than plan editing and never backfilled. */
  snap: LogSnapshot | null;
}

/** A log from a finished workout, carried with the context progression needs. */
export interface PastLog extends ExerciseLog {
  workoutId: string;
  finishedAt: string;
  week: number;
  /** The day it was done on, as lettered then. Differs from the card's day when the log came from
   *  the same work on another day of the plan. */
  dayCode: string;
  /** The log before this one, as far as progression needs it: Heavy holds a topped weight only once. */
  earlier?: Pick<ExerciseLog, 'weight' | 'feeling' | 'sets'> | null;
}

export interface Workout {
  id: string;
  planId: string;
  dayCode: string;
  week: number;
  startedAt: string;
  finishedAt: string | null;
  status: 'active' | 'done';
  /** The plan's name and the day's title when the workout started. */
  planName: string | null;
  dayTitle: string | null;
}

export interface WorkoutDetail {
  workout: Workout;
  exercises: ExerciseDef[];
  logs: Record<string, ExerciseLog>;
  /** The log the progression rules read (docs/EDITOR.md §3.2): this exercise's last one, else — when
   *  the plan sets no start weight — the last one under the same name, load and measure. */
  last: Record<string, PastLog | null>;
}

export type AchievementKind = 'pr' | 'new_weight' | 'rep_pr' | 'maxed';

export interface Achievement {
  exerciseId: string;
  name: string;
  kind: AchievementKind;
  /** The line under the badge, in English. Clients in other languages rebuild it from `data`. */
  detail: string;
  data?: { load: string; from?: number; to?: number; reps?: number; at?: number | null };
}

export interface WeightChange {
  exerciseId: string;
  name: string;
  load: LoadMode;
  from: number;
  to: number;
}

export interface WorkoutSummary {
  workout: Workout;
  durationSec: number;
  achievements: Achievement[];
  changes: WeightChange[];
  /** Counts read back from the database after the finish, not echoed from the request. */
  verification: { exercises: number; sets: number };
}

export interface Profile {
  name: string | null;
  age: number | null;
  /** Centimetres. */
  height: number | null;
  /** For the body-fat estimate, whose formula differs by sex. */
  sex: Sex | null;
}

export type Sex = 'm' | 'f';

export type BodyField = 'body_weight' | 'neck' | 'shoulders' | 'chest' | 'arm' | 'waist' | 'hips' | 'thigh' | 'calf';

export interface BodyValue {
  value: number;
  measuredAt: string;
}

export type BodySummary = Partial<Record<BodyField, BodyValue>>;

export interface PlanSummary {
  id: string;
  name: string;
  description: string;
  days: number;
  weeks: number;
  active: boolean;
  /** Anyone with the code can see and add it. */
  isPublic: boolean;
  /** Kept once made, even while private, so a link already sent works again when re-published. */
  shareCode: string | null;
  shareWeights: boolean;
}

export interface Bootstrap {
  profile: Profile;
  plans: PlanSummary[];
  /** Null until the person makes or adds a plan: Home shows the welcome screen. */
  plan: Plan | null;
  active: Workout | null;
  /** The last finished workout on the active plan. */
  lastDone: { dayCode: string; dayTitle: string | null; finishedAt: string } | null;
  doneCount: number;
  body: BodySummary;
}

export interface HistoryWorkout extends Workout {
  logs: ExerciseLog[];
}

export interface History {
  workouts: HistoryWorkout[];
  /** Every plan exercise the logs point at, from any plan, archived ones included. */
  exercises: ExerciseDef[];
  bodyWeights: BodyValue[];
}

export interface SaveExerciseBody {
  weight: number | null;
  /** null is read as 'normal': app versions still cached on phones send it for "no mark". */
  feeling: Feeling | null;
  dropWeight: number | null;
  dropReps: number | null;
  sets: SetEntry[];
}
