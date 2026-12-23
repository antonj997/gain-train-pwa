import {
  validSet,
  type ExerciseRecord,
  type RecordDoc,
  type RoutineRecord,
  type Workout,
  type WorkoutRecord,
} from "./model";
import { isDrop, setBadge } from "./drops";
import { perLog } from "./shared-records";
import { catalogueById } from "./catalogue";
import { t } from "../i18n";
import { exerciseDisplayName } from "../lib/exercise-name";

type Records = Record<string, RecordDoc> | readonly RecordDoc[];
const list = (records: Records) =>
  Array.isArray(records)
    ? (records as readonly RecordDoc[])
    : Object.values(records as Record<string, RecordDoc>);

const isWorkout = (record: RecordDoc): record is WorkoutRecord =>
  record.kind === "workout";

const sessionTime = (workout: Workout) =>
  workout.completedAt ?? workout.startedAt ?? workout.createdAt ?? 0;
/** Newest date first; same-day sessions by finish or start time, then id. */
export function sortWorkoutsNewest(a: WorkoutRecord, b: WorkoutRecord) {
  return (
    b.payload.date.localeCompare(a.payload.date) ||
    sessionTime(b.payload) - sessionTime(a.payload) ||
    b.id.localeCompare(a.id)
  );
}

const newestFirst = (records: Records) =>
  list(records)
    .filter(
      (record): record is WorkoutRecord => isWorkout(record) && !record.deleted,
    )
    .sort(sortWorkoutsNewest);
// Nearly every screen asks for this, several times each: sorted once per log.
const newestFirstOf = perLog(newestFirst);

/** Workouts that are not deleted, newest first, optionally of one status. */
export function workouts(records: Records, status?: Workout["status"]) {
  const all = newestFirstOf(records);
  // Always the caller's own list to change.
  return all.filter((record) => !status || record.payload.status === status);
}
/**
 * Started drafts, the most recently started first. Only one can be started on
 * this phone, but sync can bring another from a second device; the first one is
 * the running workout and the others are offered to resume or abandon.
 */
export const runningWorkouts = (records: Records) =>
  workouts(records, "draft")
    .filter((record) => record.payload.startedAt !== null)
    .sort(
      (a, b) =>
        b.payload.startedAt! - a.payload.startedAt! || b.id.localeCompare(a.id),
    );
export const completedWorkouts = (records: Records) =>
  workouts(records, "completed");
export const draftWorkouts = (records: Records) => workouts(records, "draft");

export const routines = (records: Records) =>
  list(records).filter(
    (record): record is RoutineRecord =>
      record.kind === "routine" && !record.deleted,
  );

export const customExercises = (records: Records) =>
  list(records).filter(
    (record): record is ExerciseRecord =>
      record.kind === "exercise" && !record.deleted,
  );

/** Each custom exercise's main category, by id, for naming workouts. */
export const customCategories = (records: Records) =>
  new Map(
    customExercises(records).map(({ id, payload }) => [id, payload.category]),
  );

const categoryCache = new WeakMap<object, Map<string, string>>();
/**
 * An exercise's main category: the catalogue's, or a custom exercise's from
 * the records (looked up once per records object). Undefined when unknown.
 */
export function exerciseCategory(
  records: Record<string, RecordDoc>,
  exerciseId: string,
): string | undefined {
  const builtin = catalogueById.get(exerciseId);
  if (builtin) return builtin.category;
  let map = categoryCache.get(records);
  if (!map) {
    map = customCategories(records);
    categoryCache.set(records, map);
  }
  return map.get(exerciseId);
}

/** Each custom exercise's saved defaults, by id, for sets added from scratch. */
export const customDefaults = (records: Records) =>
  new Map(
    customExercises(records).map(({ id, payload }) => [
      id,
      {
        category: payload.category,
        load: payload.load,
        measure: payload.measure,
      },
    ]),
  );

type HasSets = Pick<Workout, "exercises">;
/** Checked sets that would be saved: done and valid. A set and its drops count as one. */
export const doneSetCount = ({ exercises }: HasSets) =>
  exercises.reduce(
    (n, ex) =>
      n + ex.sets.filter((s) => !isDrop(s) && s.done && validSet(s)).length,
    0,
  );
/** Planned or logged sets. A set and its drops count as one. */
export const setCount = ({ exercises }: HasSets) =>
  exercises.reduce((n, ex) => n + ex.sets.filter((s) => !isDrop(s)).length, 0);

/** The first unchecked set of a workout, such as "Bench Press set 3". */
export function nextSetLabel(workout: HasSets) {
  const next = nextOpenSet(workout);
  if (!next) return null;
  const { exercise, name } = next;
  return `${exerciseDisplayName(exercise.exerciseId, exercise.name)} ${name}`;
}
/** The first unchecked set, its exercise and its name there ("set 2"); drops go with the set above them. */
export function nextOpenSet({ exercises }: HasSets) {
  for (const exercise of exercises) {
    const index = exercise.sets.findIndex((s) => !s.done && !isDrop(s));
    if (index >= 0)
      return {
        exercise,
        set: exercise.sets[index],
        name: setBadge(exercise.sets, index).name,
      };
  }
  return null;
}
