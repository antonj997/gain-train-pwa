// v6 §D13, §S: a sport logged on its own is an ordinary completed workout
// with one cardio set. It counts as a workout everywhere workouts are counted
// and never as a hard set. Pure, so it is tested (tests/sport.test.ts).
import { catalogue, catalogueById } from "./catalogue";
import {
  CARDIO_MAX,
  cardioTotals,
  distanceLabel,
  type CardioMetric,
  type DistanceUnit,
} from "../lib/cardio";
import { categoryLabel } from "../lib/catalogue-labels";
import { exerciseDisplayName } from "../lib/exercise-name";
import { durationLabel } from "../lib/labels";
import { isSport } from "../lib/sport";
import { MUSCLE_GROUP, type ExerciseMuscles, type Muscle } from "./muscles";
import {
  SCHEMA_VERSION,
  WORKOUT_NOTE_MAX,
  newSet,
  validate,
  type RecordDoc,
  type Workout,
  type WorkoutPlanMark,
  type WorkoutSet,
} from "./model";
import { completedWorkouts, customExercises, doneSetCount } from "./selectors";
import { t } from "../i18n";
import type { DoneWorkout } from "./week-match";

export type SportValues = Partial<
  Pick<WorkoutSet, "durationSec" | "distanceM" | "calories" | "heartRate">
>;

/**
 * A finished workout holding one sport (§S "Saving"): one done cardio working
 * set with the values, `duration` the time in whole minutes, no start time.
 * Throws when there is no time: the quick flow always requires one.
 */
export function sportWorkout({
  exerciseId,
  name,
  date,
  values,
  note,
  planMark,
  now = Date.now(),
}: {
  exerciseId: string;
  /** The sport's display name: the workout's name, and your own sport's. */
  name: string;
  date: string;
  values: SportValues;
  note?: string;
  planMark?: WorkoutPlanMark;
  now?: number;
}): Workout {
  const durationSec = Math.round(values.durationSec ?? 0);
  if (!(durationSec > 0) || durationSec > CARDIO_MAX.durationSec)
    throw new RangeError("A sport needs a time");
  const set: WorkoutSet = {
    ...newSet(),
    measure: "cardio",
    reps: null,
    weight: null,
    section: "working",
    done: true,
    durationSec,
  };
  for (const key of ["distanceM", "calories", "heartRate"] as const) {
    const value = values[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0)
      set[key] = value;
  }
  const text = note?.trim().slice(0, WORKOUT_NOTE_MAX);
  // A built-in sport keeps its stored (English) name, as every workout does;
  // the display follows the language.
  const exerciseName = catalogueById.get(exerciseId)?.name ?? name;
  const workout: Workout = {
    schemaVersion: SCHEMA_VERSION,
    name: name.trim().slice(0, 100),
    date,
    duration: Math.min(1440, Math.round(durationSec / 60)),
    startedAt: null,
    createdAt: now,
    completedAt: now,
    status: "completed",
    exercises: [
      {
        id: crypto.randomUUID(),
        exerciseId,
        name: exerciseName,
        sets: [set],
      },
    ],
    ...(text ? { note: text } : {}),
    ...(planMark ? { plan: planMark } : {}),
  };
  return validate("workout", workout);
}

/** Whether an exercise id is a sport: a built-in one, or your own. */
export type IsSportId = (exerciseId: string) => boolean;

/** The built-in sports only, for callers without the records. */
export const isBuiltinSport: IsSportId = (exerciseId) => {
  const builtin = catalogueById.get(exerciseId);
  return !!builtin && isSport(builtin);
};

/** Sports by id: the catalogue's and your own (category "Sport"). */
export function sportIdsLookup(
  records: Record<string, RecordDoc> | readonly RecordDoc[],
): IsSportId {
  const own = new Set(
    customExercises(records)
      .filter((record) => isSport(record.payload))
      .map((record) => record.id),
  );
  return (exerciseId) => own.has(exerciseId) || isBuiltinSport(exerciseId);
}

/** A workout that holds only sports ("annan träning" on a planned day). */
export const isSportWorkout = (
  workout: Pick<Workout, "exercises">,
  isSportId: IsSportId,
): boolean =>
  workout.exercises.length > 0 &&
  workout.exercises.every((ex) => isSportId(ex.exerciseId));

/**
 * A sport-only workout's line in lists: "1 h 30 min · 12 km", the distance
 * only when one is logged. `unitOf` gives a sport's distance unit (swimming
 * in metres).
 */
export function sportLine(
  workout: Pick<Workout, "exercises" | "duration">,
  unitOf: (exerciseId: string) => DistanceUnit = () => "km",
): string {
  const sets = workout.exercises.flatMap((ex) =>
    ex.sets.filter((s) => s.done && s.measure === "cardio"),
  );
  const totals = cardioTotals(sets);
  const minutes = totals.durationSec
    ? totals.durationSec / 60
    : (workout.duration ?? 0);
  const parts = [durationLabel(minutes)];
  if (totals.distanceM)
    parts.push(
      distanceLabel(totals.distanceM, unitOf(workout.exercises[0].exerciseId)),
    );
  return parts.join(" · ");
}

/** A workout's done sets for "{n} set", leaving sport sets out (§D13). */
export const nonSportSetCount = (
  workout: Pick<Workout, "exercises">,
  isSportId: IsSportId = isBuiltinSport,
): number =>
  doneSetCount({
    exercises: workout.exercises.filter((ex) => !isSportId(ex.exerciseId)),
  });

/**
 * A planned day filled by sports (§D13): "Annan träning: Alpin skidåkning".
 * `names` are the sports' display names; null for none.
 */
export function otherTrainingLine(names: readonly string[]): string | null {
  const unique = [...new Set(names)];
  return unique.length
    ? t("sport.otherTraining", { sport: unique.join(", ") })
    : null;
}

/**
 * Finished workouts as week matching takes them (§D9), with `sport` set on
 * those that hold only sports, so a planned day they fill is other training.
 */
export const doneWorkoutsOf = (
  workouts: readonly {
    id: string;
    payload: Pick<Workout, "date" | "routineId" | "exercises">;
  }[],
  isSportId: IsSportId,
): DoneWorkout[] =>
  workouts.map((r) => ({
    id: r.id,
    date: r.payload.date,
    routineId: r.payload.routineId ?? null,
    ...(isSportWorkout(r.payload, isSportId) ? { sport: true } : {}),
  }));

// ---- The "Logga sport" sheet (§S)

/** The sports a workout logged most recently, latest first (§S "Senast"). */
export function recentSports(
  records: Record<string, RecordDoc> | readonly RecordDoc[],
  limit = 5,
  isSportId: IsSportId = sportIdsLookup(records),
): string[] {
  const workouts = completedWorkouts(records)
    .slice()
    .sort(
      (a, b) =>
        b.payload.date.localeCompare(a.payload.date) ||
        (b.payload.completedAt ?? 0) - (a.payload.completedAt ?? 0),
    );
  const ids: string[] = [];
  for (const w of workouts)
    for (const ex of w.payload.exercises)
      if (isSportId(ex.exerciseId) && !ids.includes(ex.exerciseId)) {
        ids.push(ex.exerciseId);
        if (ids.length >= limit) return ids;
      }
  return ids;
}

/** A sport the sheet can log: built in or your own. */
export type SportEntry = {
  id: string;
  /** The stored name (English for a built-in). */
  name: string;
  category: string;
  categories?: readonly string[];
  equipment?: string;
  aliases?: readonly string[];
  custom: boolean;
};

/**
 * Every sport, built in and your own, A–Ö by the name shown (Swedish order:
 * å, ä, ö last). Deleted and hidden ones are left out.
 */
export function sportEntries(
  records: Record<string, RecordDoc> | readonly RecordDoc[],
  hidden: ReadonlySet<string> = new Set(),
): SportEntry[] {
  const builtin: SportEntry[] = catalogue.filter(isSport).map((e) => ({
    id: e.id,
    name: e.name,
    category: e.category,
    equipment: e.equipment,
    aliases: e.aliases,
    custom: false,
  }));
  const own: SportEntry[] = customExercises(records)
    .filter((r) => isSport(r.payload))
    .map((r) => ({
      id: r.id,
      name: r.payload.name,
      category: r.payload.category,
      categories: r.payload.categories,
      aliases: r.payload.aliases,
      custom: true,
    }));
  const shown = (e: SportEntry) => exerciseDisplayName(e.id, e.name);
  return [...builtin, ...own]
    .filter((e) => !hidden.has(e.id))
    .sort((a, b) => shown(a).localeCompare(shown(b), "sv"));
}

const METRIC_LABEL = {
  time: "cardio.metricTime",
  distance: "cardio.metricDistance",
  calories: "cardio.metricCalories",
  heartRate: "cardio.metricHeartRate",
} as const;

/** A sport's fields as its row's subline: "Tid · distans". */
export function sportFieldsLine(fields: readonly CardioMetric[]): string {
  const shown = fields.filter(
    (f): f is keyof typeof METRIC_LABEL => f in METRIC_LABEL,
  );
  return shown
    .map((f, i) => {
      const label = t(METRIC_LABEL[f]);
      return i ? label.toLocaleLowerCase() : label;
    })
    .join(" · ");
}

/** The groups a sport trains, in the chips' order (Ben, Säte, … Bål). */
const GROUP_ORDER = [
  "Legs",
  "Glutes",
  "Chest",
  "Back",
  "Shoulders",
  "Arms",
  "Core",
] as const;

/**
 * "Tränar ben, säte, bål": the groups of a sport's main and helping muscles,
 * lower case after the first; null when it trains none.
 */
export function sportTrainsLine(muscles: ExerciseMuscles): string | null {
  const groups = new Set(
    (Object.keys(muscles) as Muscle[])
      .filter((m) => muscles[m])
      .map((m) => MUSCLE_GROUP[m]),
  );
  const names = GROUP_ORDER.filter((g) => groups.has(g)).map((g) =>
    categoryLabel(g).toLocaleLowerCase(),
  );
  return names.length ? t("sport.trains", { groups: names.join(", ") }) : null;
}

/**
 * The one sport a workout holds, for editing it in the sport form: a finished
 * workout with one sport and one cardio set. Null for anything else, which
 * keeps the ordinary editor.
 */
export function editableSport(
  workout: Pick<Workout, "status" | "exercises">,
  isSportId: IsSportId,
): { exerciseId: string; name: string; values: SportValues } | null {
  if (workout.status !== "completed" || workout.exercises.length !== 1)
    return null;
  const [ex] = workout.exercises;
  if (!isSportId(ex.exerciseId) || ex.sets.length !== 1) return null;
  const [set] = ex.sets;
  if (set.measure !== "cardio") return null;
  const values: SportValues = {};
  for (const key of [
    "durationSec",
    "distanceM",
    "calories",
    "heartRate",
  ] as const) {
    const value = set[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0)
      values[key] = value;
  }
  return { exerciseId: ex.exerciseId, name: ex.name, values };
}

/**
 * A sport workout with new values, date and note: the set keeps its id and
 * the workout its times and plan mark; the duration follows the time. Throws
 * without a time, as `sportWorkout` does.
 */
export function editedSportWorkout(
  workout: Workout,
  { date, values, note }: { date: string; values: SportValues; note?: string },
): Workout {
  const durationSec = Math.round(values.durationSec ?? 0);
  if (!(durationSec > 0) || durationSec > CARDIO_MAX.durationSec)
    throw new RangeError("A sport needs a time");
  const [ex] = workout.exercises;
  const [old] = ex.sets;
  const set: WorkoutSet = {
    ...old,
    durationSec,
    distanceM: undefined,
    calories: undefined,
    heartRate: undefined,
  };
  for (const key of ["distanceM", "calories", "heartRate"] as const) {
    const value = values[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0)
      set[key] = value;
  }
  for (const key of ["distanceM", "calories", "heartRate"] as const)
    if (set[key] === undefined) delete set[key];
  const text = note?.trim().slice(0, WORKOUT_NOTE_MAX);
  const { note: _note, ...rest } = workout;
  return validate("workout", {
    ...rest,
    date,
    duration: Math.min(1440, Math.round(durationSec / 60)),
    exercises: [{ ...ex, sets: [set] }],
    ...(text ? { note: text } : {}),
  });
}
