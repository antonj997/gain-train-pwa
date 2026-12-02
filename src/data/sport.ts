// v6 §D13, §S: a sport logged on its own is an ordinary completed workout
// with one cardio set. It counts as a workout everywhere workouts are counted
// and never as a hard set. Pure, so it is tested (tests/sport.test.ts).
import { catalogueById } from "./catalogue";
import {
  CARDIO_MAX,
  cardioTotals,
  distanceLabel,
  type DistanceUnit,
} from "../lib/cardio";
import { durationLabel } from "../lib/labels";
import { isSport } from "../lib/sport";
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
import { customExercises, doneSetCount } from "./selectors";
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
