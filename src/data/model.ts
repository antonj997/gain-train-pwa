import { z } from "zod";
import { hasUnfinishedInput } from "../lib/set-input";
import { hasExtraWeight } from "../lib/set-load";
import { isIsoDay, isoDate } from "../lib/dates";
import { CARDIO_MAX, cardioLabel } from "../lib/cardio";
import { HOLD_MAX, holdLabel } from "../lib/rep-hold";
import { normalizeDrops } from "./drops";
import { knownMuscles } from "./muscles";
import { t } from "../i18n";
import {
  formatWeightValue,
  getWeightUnit,
  type WeightUnit,
} from "../lib/units";
/** Every load a set can have. Older apps know the first three only. */
export const SET_LOADS = ["weight", "bodyweight", "assisted", "none"] as const;
/** The highest reps in reserve a set stores; it reads "3+". */
export const RIR_MAX = 3;
/** A whole-workout note's longest length, in characters. */
export const WORKOUT_NOTE_MAX = 1000;
export const setSchema = z.object({
  id: z.string().uuid(),
  reps: z.number().int().min(0).max(10000).nullable(),
  weight: z.number().min(0).max(10000).nullable(),
  bodyWeightKg: z.number().finite().positive().max(1000).optional(),
  extraWeight: z.boolean().optional(),
  /**
   * "none": no load at all, neither weight nor bodyweight, for planks,
   * stretches and mobility work. Its weight is always null, and volume,
   * records and estimated maxes skip it.
   */
  load: z.enum(SET_LOADS),
  measure: z.enum(["reps", "seconds", "cardio"]).optional(),
  /**
   * Optional reps in reserve, picked after the set: 0, 1, 2 or 3, where 3
   * means "3 or more". Absent (or null) when nobody chose one. See rir.ts.
   */
  rir: z.number().int().min(0).max(RIR_MAX).nullish(),
  /**
   * The finer reps in reserve behind a stored 3 (v6's 0–5+ scale): 4, or 5
   * meaning "5 or more". Read only when rir is 3 (rirOf in rir.ts); a set with
   * rir 3 and no rirHigh is an older "3 or more". The server trigger checks
   * rir alone (0–3), so RIR 4 and 5 need no migration, and older apps keep
   * the field and read "3+", which is still true.
   */
  rirHigh: z.union([z.literal(4), z.literal(5)]).nullish(),
  /** Cardio sets (gym machines) only: reps and weight stay null. */
  durationSec: z.number().int().min(0).max(CARDIO_MAX.durationSec).nullish(),
  distanceM: z.number().finite().min(0).max(CARDIO_MAX.distanceM).nullish(),
  level: z.number().finite().min(0).max(CARDIO_MAX.level).nullish(),
  calories: z.number().finite().min(0).max(CARDIO_MAX.calories).nullish(),
  /** Treadmill incline in percent. */
  inclinePct: z.number().finite().min(0).max(CARDIO_MAX.inclinePct).nullish(),
  /** Average heart rate in beats per minute. */
  heartRate: z.number().finite().min(0).max(CARDIO_MAX.heartRate).nullish(),
  /**
   * Reps sets only: seconds each rep is held ("6 reps with a 2 s hold"). Shown
   * while the exercise's count is "Reps + hold" (see rep-hold.ts).
   */
  holdSec: z.number().int().min(0).max(HOLD_MAX).nullish(),
  section: z.enum(["working", "warmup", "winddown"]),
  done: z.boolean(),
  /** Continues the set above at a lower weight. See drops.ts. */
  drop: z.boolean().optional(),
  /**
   * A routine's set only: its weight and reps were typed in the routine
   * editor as a target ("Mål"), so starting the routine fills them in.
   * Without it a routine's values are older ones (from before routines
   * stopped storing weights): the editor shows them as placeholders and a
   * start uses them only when there is no history. See routine-targets.ts.
   */
  target: z.boolean().optional(),
});
/** An exercise's rep range in a routine, such as 8–12. */
export const repRangeSchema = z
  .object({
    min: z.number().int().min(1).max(1000),
    max: z.number().int().min(1).max(1000),
  })
  .refine((range) => range.max >= range.min);
export const exerciseSchema = z.object({
  id: z.string().uuid(),
  exerciseId: z.string().min(1).max(200),
  name: z.string().trim().min(1).max(100),
  sets: z.array(setSchema).max(100),
  /** Optional rep range a routine plans, such as 8–12. Copied into workouts. */
  repRange: repRangeSchema.optional(),
  /**
   * A workout's exercise only: its target was lowered by the fatigue rule
   * (v6 §D10), so the next target is not based on this session. Removed by
   * Undo. Unknown exercise fields pass the server trigger; no migration.
   */
  fatigue: z.literal("lowered").optional(),
});
// Records without a schemaVersion were written by version 1. Bump SCHEMA_VERSION
// when a release changes what existing fields mean; older apps then open those
// records read-only instead of saving over them.
// 2: cardio sets (measure "cardio" with durationSec, distanceM, level, calories).
// Not bumped for inclinePct and heartRate on cardio sets, holdSec on reps sets,
// or the library's cardioFields, repHold and weightUnits: they are new optional fields that
// older apps keep as they are (keepUnknownFields) and nothing existing changed
// meaning.
// Not bumped for a routine's folder, a routine set's target flag or an
// exercise's repRange either: optional fields older apps keep, and the
// server trigger does not check them.
// Not bumped for load "none", a load on a timed hold, a set's rir or the
// workout's note either: rir and note are optional fields older apps keep, and
// a record with load "none" or a weighted hold fails an older app's validation,
// so it parks the row (sync's quarantine) instead of misreading it.
// Not bumped for v6 either: a set's rirHigh, an exercise's fatigue mark and
// the library's exerciseNotes, weightSteps, restSeconds and askRir are optional fields
// older apps keep, and nothing existing changed meaning (rir stays 0–3, where
// 3 still means "3 or more"). The server trigger checks none of them.
export const SCHEMA_VERSION = 2;
const schemaVersion = z.number().int().positive().optional();
export const workoutSchema = z.object({
  schemaVersion,
  routineId: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  duration: z.number().int().min(0).max(1440).nullable(),
  startedAt: z.number().nullable(),
  createdAt: z.number().finite().min(0).optional(),
  completedAt: z.number().finite().min(0).optional(),
  status: z.enum(["draft", "completed"]),
  exercises: z.array(exerciseSchema).max(100),
  /** Optional plain-text note on the whole workout, written when it is finished. */
  note: z.string().max(WORKOUT_NOTE_MAX).nullish(),
  /**
   * Set when the workout was started inside a plan's phase: the week, whether
   * it was a deload week and the planned working weights it prefilled, by
   * exercise id. The cards show it as "Plan week 3: 85 kg".
   */
  plan: z
    .object({
      planId: z.string().uuid(),
      week: z.number().int().min(1).max(300),
      weeks: z.number().int().min(1).max(300),
      deload: z.boolean().optional(),
      loads: z
        .record(
          z.string().min(1).max(200),
          z.number().finite().min(0).max(10000),
        )
        .optional(),
    })
    .optional(),
});
export const routineSchema = z.object({
  schemaVersion,
  name: z.string().trim().min(1).max(100),
  exercises: z.array(exerciseSchema).max(100),
  /** Id of this routine's row in shared_routines while it is shared. */
  sharedId: z.string().uuid().optional(),
  /** Id of the shared routine this one was copied from. It works without that row. */
  sharedFrom: z.string().uuid().optional(),
  /**
   * The Library folder it sits in ("Push/Pull/Ben"), by name. A folder exists
   * while a routine is in it. Not shared, and plans ignore it.
   */
  folder: z.string().trim().min(1).max(40).optional(),
});
export const customSchema = z.object({
  schemaVersion,
  name: z.string().trim().min(1).max(100),
  category: z.string().max(50),
  note: z.string().max(1000),
  favourite: z.boolean().default(false),
  /** Extra categories it also trains, besides `category`. Not shared. */
  categories: z.array(z.string().min(1).max(50)).max(20).optional(),
  /** Id of this exercise's row in shared_exercises while it is shared. */
  sharedId: z.string().uuid().optional(),
  /** Id of the shared row this exercise was copied from. It works without that row. */
  sharedFrom: z.string().uuid().optional(),
  /** Copied from a shared exercise; used by search. */
  equipment: z.string().max(50).optional(),
  aliases: z.array(z.string().max(100)).max(20).optional(),
  load: z.enum(["weight", "bodyweight", "assisted"]).optional(),
  measure: z.string().max(20).optional(),
  /**
   * The muscles it trains, from the muscle picker: muscle id → 1 (main) or
   * 0.5 (helping). Absent on older exercises, whose categories stand in.
   * Entries this version doesn't know (a newer app's muscle or level) are
   * dropped instead of failing the record; a save keeps them. Not shared.
   */
  muscles: z.record(z.string(), z.unknown()).transform(knownMuscles).optional(),
  /**
   * The icon it shows: "body" or an equipment glyph (CUSTOM_ICONS). Absent,
   * or one this version doesn't know, shows the dumbbell. Not shared.
   */
  icon: z.string().max(30).optional(),
});
const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isIsoDay);

export const levels = ["beginner", "intermediate", "experienced"] as const;
/** One lift a plan raises: from startKg in week 1 to targetKg in its last normal week. */
export const progressionSchema = z.object({
  exerciseId: z.string().min(1).max(200),
  name: z.string().trim().min(1).max(100),
  /** The reps the planned weight is for. */
  reps: z.number().int().min(1).max(100),
  startKg: z.number().finite().positive().max(10000),
  targetKg: z.number().finite().positive().max(10000),
  /** The training level the suggestion was made for; the user can change it. */
  level: z.enum(levels).catch("intermediate"),
  /** Week number (1 = the phase's first week) to a weight the user typed over the line. */
  overrides: z
    .record(
      z.string().regex(/^\d{1,3}$/),
      z.number().finite().min(0).max(10000),
    )
    .optional(),
  /** The lift goal made from this row with "Also add as a goal". */
  goalId: z.string().uuid().optional(),
});

/** One day of a plan: a routine id, "rest", a day type or group (see part D), or nothing. */
const planCell = z.string().min(1).max(100).nullable();
export const planSchema = z
  .object({
    schemaVersion,
    name: z.string().trim().min(1).max(100),
    startDate: isoDay,
    endDate: isoDay,
    cycleWeeks: z.number().int().min(1).max(6),
    /** cycleWeeks rows of seven days, Monday first. The rows repeat from startDate. */
    template: z.array(z.array(planCell).length(7)).min(1).max(6),
    /** ISO date to cell. A dated cell replaces the template for that day. */
    overrides: z.record(isoDay, planCell),
    goalIds: z.array(z.string().uuid()).max(50),
    /** A paused plan is kept but plans nothing and blocks no other plan's dates. */
    paused: z.boolean().optional(),
    /**
     * Per cycle week: "deload" or "normal". Anything else, a missing entry or
     * a list of another length (an older app changed the cycle) reads as
     * normal; see weekKindsOf() in phase.ts.
     */
    weekKinds: z.array(z.string().max(20)).max(6).optional(),
    /**
     * v6 F1: the phase's deload weeks by number (1 = its first week), set by
     * a length-based preset such as "7 + 1" for 8 weeks, which a cycle of at
     * most six weeks cannot hold. When present it decides the deload weeks
     * and weekKinds is ignored. Unchecked by the server trigger, like
     * weekKinds, so no migration.
     */
    deloadWeeks: z.array(z.number().int().min(1).max(60)).max(30).optional(),
    /** How a deload week lightens routines: load cut and share of working sets kept. */
    deload: z
      .object({
        loadPct: z.number().int().min(0).max(50),
        setsPct: z.number().int().min(10).max(100),
      })
      .optional(),
    /** Lifts to raise over the phase, week by week. See progression.ts. */
    progression: z.array(progressionSchema).max(40).optional(),
  })
  .superRefine((plan, ctx) => {
    if (plan.endDate < plan.startDate)
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "end" });
    if (plan.template.length !== plan.cycleWeeks)
      ctx.addIssue({ code: "custom", path: ["template"], message: "weeks" });
  });

export const goalSchema = z
  .object({
    schemaVersion,
    kind: z.enum(["bodyweight", "lift"]),
    /** Bodyweight goal: the weight to reach. Lift goal: the weight to lift. */
    targetKg: z.number().finite().positive().max(10000),
    /** Lift goal: the exercise, and the reps the weight is lifted for. */
    exerciseId: z.string().min(1).max(200).optional(),
    exerciseName: z.string().trim().min(1).max(100).optional(),
    reps: z.number().int().min(1).max(1000).optional(),
    /** True when the target is an estimated one-rep max rather than a set. */
    estimated: z.boolean().optional(),
    /** Bodyweight goal: the weight when the goal was set, the progress bar's start. */
    startKg: z.number().finite().positive().max(1000).optional(),
    byDate: isoDay,
    createdAt: z.number().finite().min(0),
    /** Set when the goal is reached. */
    reachedOn: isoDay.optional(),
    /**
     * Lift goal: the Mondays of check-in weeks the user skipped. Optional and
     * unchecked by the server trigger, so no schema bump; the rest of a
     * check-in (when it is due, its result) is worked out from the log.
     */
    checkinSkips: z.array(isoDay).max(100).optional(),
  })
  .superRefine((goal, ctx) => {
    if (goal.kind === "lift" && !goal.exerciseId)
      ctx.addIssue({ code: "custom", path: ["exerciseId"], message: "lift" });
  });

/** A named day for plans, such as "Legday": routines to start and categories to suggest from. */
export const groupSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  routineIds: z.array(z.string().uuid()).max(50),
  categories: z.array(z.string().min(1).max(50)).max(20),
});

/**
 * The fields a cardio exercise shows and its distance unit. Names are kept as
 * text, so a field a newer app adds does not make the library invalid; the
 * app reads them with cardioFieldsOf().
 */
export const cardioFieldsSchema = z.object({
  fields: z.array(z.string().min(1).max(20)).max(20),
  distanceUnit: z.string().max(10).optional(),
});
export const MAX_CARDIO_SETTINGS = 2000;
/** An exercise note's longest length, in characters (library exerciseNotes). */
export const EXERCISE_NOTE_MAX = 300;
/** The longest rest time an exercise can have, in seconds. */
export const REST_MAX = 600;

/** The user's synced exercise settings and routine groups. One record per account. */
export const librarySchema = z.object({
  schemaVersion,
  hiddenExerciseIds: z.array(z.string().min(1).max(200)).max(5000),
  groups: z.array(groupSchema).max(50).optional(),
  /** Per exercise id, built-in or custom: the cardio fields chosen with "Fields…". */
  cardioFields: z
    .record(z.string().min(1).max(200), cardioFieldsSchema)
    .refine((value) => Object.keys(value).length <= MAX_CARDIO_SETTINGS)
    .optional(),
  /** Ids of exercises whose count is "Reps + hold": each set has a hold field. */
  repHold: z
    .array(z.string().min(1).max(200))
    .max(MAX_CARDIO_SETTINGS)
    .optional(),
  /**
   * Per exercise id: its own weight unit ("kg" or "lb"), where it differs
   * from the device's default (exercise-units.ts). Kept as text, so a unit a
   * newer app adds does not make the library invalid.
   */
  weightUnits: z
    .record(z.string().min(1).max(200), z.string().min(1).max(10))
    .refine((value) => Object.keys(value).length <= MAX_CARDIO_SETTINGS)
    .optional(),
  /**
   * v6, per exercise id (built-in or custom): the note shown under the
   * exercise's heading in every workout. Empty text removes the entry
   * (exercise-settings.ts).
   */
  exerciseNotes: z
    .record(z.string().min(1).max(200), z.string().max(EXERCISE_NOTE_MAX))
    .refine((value) => Object.keys(value).length <= MAX_CARDIO_SETTINGS)
    .optional(),
  /**
   * v6, per exercise id: its weight step in kg (the pad's −/+, drop and
   * fatigue rounding, targets). Absent means the equipment's default.
   */
  weightSteps: z
    .record(z.string().min(1).max(200), z.number().finite().positive().max(20))
    .refine((value) => Object.keys(value).length <= MAX_CARDIO_SETTINGS)
    .optional(),
  /**
   * v6, per exercise id: its own rest time in seconds, 0–600, where 0 turns
   * the timer off for that exercise. Absent means it follows the rest
   * preference (preferences.ts, rest-tiers.ts).
   */
  restSeconds: z
    .record(z.string().min(1).max(200), z.number().int().min(0).max(REST_MAX))
    .refine((value) => Object.keys(value).length <= MAX_CARDIO_SETTINGS)
    .optional(),
  /**
   * Per exercise id: whether the pad asks for its sets' RIR, where it differs
   * from "Fråga efter RIR" in Settings. Absent means it follows Settings.
   */
  askRir: z
    .record(z.string().min(1).max(200), z.boolean())
    .refine((value) => Object.keys(value).length <= MAX_CARDIO_SETTINGS)
    .optional(),
});

export type Workout = z.infer<typeof workoutSchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
export type WorkoutSet = z.infer<typeof setSchema>;
export type Routine = z.infer<typeof routineSchema>;
export type CustomExercise = z.infer<typeof customSchema>;
export type Plan = z.infer<typeof planSchema>;
export type Goal = z.infer<typeof goalSchema>;
export type Library = z.infer<typeof librarySchema>;
export type RoutineGroup = z.infer<typeof groupSchema>;
export type ProgressionItem = z.infer<typeof progressionSchema>;
export type Level = (typeof levels)[number];
export type WorkoutPlanMark = NonNullable<Workout["plan"]>;
export type Kind =
  "workout" | "routine" | "exercise" | "plan" | "goal" | "library";
export type Payload =
  Workout | Routine | CustomExercise | Plan | Goal | Library;
interface RecordBase {
  id: string;
  revision: number;
  deleted: boolean;
  localVersion: number;
  dirty: boolean;
  conflict?: RemoteDoc;
  /** Set when the server refused this change; it is resent after the next edit or a retry. */
  syncError?: string;
  /**
   * The refusal came from a server older than the record (see
   * needsNewerServer in sync.ts): the record is sent again on the next sync.
   */
  retryOnSync?: boolean;
}
// Checking `kind` narrows `payload`, so callers need no casts.
export type WorkoutRecord = RecordBase & { kind: "workout"; payload: Workout };
export type RoutineRecord = RecordBase & { kind: "routine"; payload: Routine };
export type ExerciseRecord = RecordBase & {
  kind: "exercise";
  payload: CustomExercise;
};
export type PlanRecord = RecordBase & { kind: "plan"; payload: Plan };
export type GoalRecord = RecordBase & { kind: "goal"; payload: Goal };
export type LibraryRecord = RecordBase & { kind: "library"; payload: Library };
export type RecordDoc =
  | WorkoutRecord
  | RoutineRecord
  | ExerciseRecord
  | PlanRecord
  | GoalRecord
  | LibraryRecord;

/** Every record kind this version understands. Older versions park the others. */
export const recordKinds = [
  "workout",
  "routine",
  "exercise",
  "plan",
  "goal",
  "library",
] as const satisfies readonly Kind[];

/** A short name for lists and messages; goals and library records have none. */
export function recordLabel(record: RecordDoc | RemoteDoc) {
  const p = record.payload as { name?: unknown };
  if (typeof p.name === "string") return p.name;
  return record.kind === "goal"
    ? t("kind.goal")
    : record.kind === "library"
      ? t("kind.library")
      : t("kind.record");
}
export interface RemoteDoc {
  id: string;
  kind: Kind;
  payload: Payload;
  revision: number;
  deleted: boolean;
  change_seq: number;
}
export interface Operation {
  opId: string;
  id: string;
  kind: Kind;
  payload: Payload;
  deleted: boolean;
  baseRevision: number;
  localVersion: number;
}
export interface LocalState {
  records: Record<string, RecordDoc>;
  outbox: Operation[];
  cursor: number;
  /** Downloaded rows this version could not read; retried on every sync. */
  quarantine?: Record<string, RemoteDoc>;
}
export const emptyState = (): LocalState => ({
  records: {},
  outbox: [],
  cursor: 0,
});
export const today = () => isoDate(new Date());
export const newSet = (prior?: WorkoutSet): WorkoutSet => ({
  id: crypto.randomUUID(),
  reps: prior?.reps ?? null,
  weight: prior?.weight ?? null,
  load: prior?.load ?? "weight",
  // A cardio set starts blank: the time and distance are not copied.
  ...(prior?.measure ? { measure: prior.measure } : {}),
  ...(prior?.extraWeight !== undefined
    ? { extraWeight: prior.extraWeight }
    : {}),
  section: prior?.section ?? "working",
  done: false,
  ...(prior?.drop ? { drop: true } : {}),
  // The hold is part of how the set is done, like its reps.
  ...(typeof prior?.holdSec === "number" ? { holdSec: prior.holdSec } : {}),
});
const inRange = (value: number | null | undefined, max: number) =>
  value === null ||
  value === undefined ||
  (Number.isFinite(value) && value >= 0 && value <= max);
/** A cardio set has a time and no reps or weight; its other values are optional. */
function validCardioSet(s: WorkoutSet) {
  return (
    !hasUnfinishedInput(s) &&
    s.reps === null &&
    s.weight === null &&
    typeof s.durationSec === "number" &&
    Number.isInteger(s.durationSec) &&
    s.durationSec > 0 &&
    s.durationSec <= CARDIO_MAX.durationSec &&
    inRange(s.distanceM, CARDIO_MAX.distanceM) &&
    inRange(s.level, CARDIO_MAX.level) &&
    inRange(s.calories, CARDIO_MAX.calories) &&
    inRange(s.inclinePct, CARDIO_MAX.inclinePct) &&
    inRange(s.heartRate, CARDIO_MAX.heartRate)
  );
}
const validHold = (s: WorkoutSet) =>
  s.holdSec === null ||
  s.holdSec === undefined ||
  (Number.isInteger(s.holdSec) && s.holdSec >= 0 && s.holdSec <= HOLD_MAX);
const validRir = (s: WorkoutSet) =>
  s.rir === null ||
  s.rir === undefined ||
  (Number.isInteger(s.rir) && s.rir >= 0 && s.rir <= RIR_MAX);
/**
 * A checked set's values make sense. A timed hold may carry any load but
 * assisted: bodyweight, bodyweight plus weight, a plain weight (a kettlebell
 * held for time) or none. A set with no load has no weight.
 */
export function validSet(s: WorkoutSet) {
  if (s.measure === "cardio") return validCardioSet(s);
  return (
    !hasUnfinishedInput(s) &&
    validHold(s) &&
    s.reps !== null &&
    s.reps > 0 &&
    Number.isInteger(s.reps) &&
    s.reps <= 10000 &&
    validRir(s) &&
    (s.measure !== "seconds" || s.load !== "assisted") &&
    (s.extraWeight !== true || s.load === "bodyweight") &&
    (!hasExtraWeight(s) ||
      (s.weight !== null &&
        Number.isFinite(s.weight) &&
        s.weight > 0 &&
        s.weight <= 10000)) &&
    (s.load === "none"
      ? s.weight === null
      : s.load === "bodyweight" ||
        (s.weight !== null && s.weight >= 0 && s.weight <= 10000))
  );
}
export class RecordValidationError extends Error {}

/** True when a newer app version saved this record; this version must not overwrite it. */
export const isFromNewerApp = (payload: unknown) =>
  ((payload as { schemaVersion?: unknown } | null)?.schemaVersion as number) >
  SCHEMA_VERSION;

const editorOnlyFields = new Set(["inputText"]);
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

// zod drops keys it does not know. Copy them back so fields added by a newer app
// version survive when this version saves the record. Editor-only state never does.
export function keepUnknownFields<T>(original: unknown, parsed: T): T {
  if (Array.isArray(parsed))
    return (
      Array.isArray(original)
        ? parsed.map((item, i) => keepUnknownFields(original[i], item))
        : parsed
    ) as T;
  if (!isPlainObject(parsed) || !isPlainObject(original)) return parsed;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(original))
    if (!(key in parsed) && !editorOnlyFields.has(key)) result[key] = value;
  for (const [key, value] of Object.entries(parsed))
    result[key] = keepUnknownFields(original[key], value);
  return result as T;
}

export function validate(kind: "workout", payload: unknown): Workout;
export function validate(kind: "routine", payload: unknown): Routine;
export function validate(kind: "exercise", payload: unknown): CustomExercise;
export function validate(kind: "plan", payload: unknown): Plan;
export function validate(kind: "goal", payload: unknown): Goal;
export function validate(kind: "library", payload: unknown): Library;
export function validate(kind: Kind, payload: unknown): Payload;
export function validate(kind: Kind, payload: unknown): Payload {
  const schema = {
    workout: workoutSchema,
    routine: routineSchema,
    exercise: customSchema,
    plan: planSchema,
    goal: goalSchema,
    library: librarySchema,
  }[kind as string] as z.ZodTypeAny | undefined;
  if (!schema) throw new RecordValidationError(t("val.unknownType"));
  const result = schema.safeParse(payload);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.at(-1);
    const candidate = payload as { exercises?: Exercise[] };
    const candidateSet =
      candidate?.exercises?.[Number(issue.path[1])]?.sets?.[
        Number(issue.path[3])
      ];
    if (field === "weight" && candidateSet && hasExtraWeight(candidateSet))
      throw new RecordValidationError(t("val.addedWeight"));
    const messages: Record<string, string> = {
      name: t("val.name"),
      date: t("val.date"),
      duration: t("val.duration"),
      weight: t("val.weight"),
      bodyWeightKg: t("val.bodyWeightKg"),
      extraWeight: t("val.extraWeight"),
      measure: t("val.measure"),
      durationSec: t("val.durationSec"),
      distanceM: t("val.distanceM"),
      level: t("val.level"),
      calories: t("val.calories"),
      inclinePct: t("val.inclinePct"),
      heartRate: t("val.heartRate"),
      holdSec: t("val.holdSec"),
      cardioFields: t("val.cardioFields"),
      repHold: t("val.repHold"),
      weightUnits: t("val.weightUnits"),
      load: t("val.load"),
      rir: t("val.rir"),
      rirHigh: t("val.rir"),
      note: t("val.note"),
      section: t("val.section"),
      exercises: t("val.exercises"),
      sets: t("val.sets"),
      startDate: t("val.startDate"),
      endDate: t("val.endDate"),
      cycleWeeks: t("val.cycleWeeks"),
      template: t("val.template"),
      overrides: t("val.overrides"),
      goalIds: t("val.goalIds"),
      kind: t("val.kind"),
      targetKg: t("val.targetKg"),
      exerciseId: t("val.exerciseId"),
      byDate: t("val.byDate"),
      hiddenExerciseIds: t("val.hiddenExerciseIds"),
      groups: t("val.groups"),
      routineIds: t("val.routineIds"),
      startKg: t("val.startKg"),
    };
    if (field === "reps") {
      const timed = candidateSet?.measure === "seconds";
      throw new RecordValidationError(
        t(timed ? "val.secondsRange" : "val.repsRange"),
      );
    }
    throw new RecordValidationError(
      messages[String(field)] ?? t("val.checkDetails"),
    );
  }
  const p = keepUnknownFields(payload, result.data);
  if (kind === "workout" || kind === "routine") {
    if (
      (payload as Workout | Routine).exercises.some((ex) =>
        ex.sets.some(hasUnfinishedInput),
      )
    )
      throw new RecordValidationError(t("val.finishEntering"));
    for (const ex of (p as Workout | Routine).exercises) {
      ex.sets = normalizeDrops(ex.sets);
      for (const s of ex.sets) {
        if (s.measure === "cardio") {
          if (s.reps !== null || s.weight !== null)
            throw new RecordValidationError(t("val.cardioNoReps"));
          if (s.done && !validSet(s))
            throw new RecordValidationError(t("val.cardioNeedsTime"));
          continue;
        }
        if (s.extraWeight === true && s.load !== "bodyweight")
          throw new RecordValidationError(t("val.extraBodyweightOnly"));
        if (hasExtraWeight(s) && s.weight !== null && s.weight <= 0)
          throw new RecordValidationError(t("val.addedWeightRange"));
        if (s.measure === "seconds" && s.load === "assisted")
          throw new RecordValidationError(t("val.timedBodyweight"));
        if (s.load === "none" && s.weight !== null)
          throw new RecordValidationError(t("val.noLoadWeight"));
        if (s.done && !validSet(s))
          throw new RecordValidationError(t("val.checkedInvalid"));
      }
    }
  }
  if (kind === "workout") {
    const w = p as Workout;
    if (!isIsoDay(w.date)) throw new RecordValidationError(t("val.date"));
    if (
      w.status === "completed" &&
      !w.exercises.some((e) => e.sets.some((s) => s.done))
    )
      throw new RecordValidationError(t("val.completeOne"));
  }
  return p;
}
/**
 * A set as text: "60 kg × 6", "BW × 10", "45 sec". A reps set with a hold
 * adds it, "60 kg × 6 · 2 s", unless `withHold` is false: records and
 * estimated maxes are weight × reps, and their labels leave the hold out.
 */
export const labelSet = (
  s: WorkoutSet,
  withHold = true,
  /** The exercise's unit (useWeightUnits); the default unit otherwise. */
  unit: WeightUnit = getWeightUnit(),
): string => {
  if (s.measure === "cardio") return cardioLabel(s);
  const hold = withHold ? holdLabel(s) : "";
  return hold ? `${labelLift(s, unit)} · ${hold}` : labelLift(s, unit);
};
const labelLift = (s: WorkoutSet, unit: WeightUnit) => {
  const kg = s.weight === null ? "null" : formatWeightValue(s.weight, unit);
  if (hasExtraWeight(s))
    return (
      t("label.bwPlus", { kg, unit }) +
      (s.measure === "seconds"
        ? ` · ${t("label.sec", { n: s.reps })}`
        : ` × ${s.reps}`)
    );
  // A weighted hold: "24 kg · 45 sec".
  if (s.measure === "seconds" && s.load === "weight")
    return `${kg} ${unit} · ${t("label.sec", { n: s.reps })}`;
  if (s.measure === "seconds") return t("label.sec", { n: s.reps });
  if (s.load === "none") return t("label.noneReps", { n: s.reps });
  if (s.load === "bodyweight") return t("label.bwReps", { n: s.reps });
  if (s.load === "assisted") return t("label.assist", { kg, unit, n: s.reps });
  return t("label.weight", { kg, unit, n: s.reps });
};
export const repeatExercises = (items: Exercise[]) =>
  items.map((e) => ({
    ...e,
    id: crypto.randomUUID(),
    sets: e.sets.map((s) => newSet(s)),
  }));
