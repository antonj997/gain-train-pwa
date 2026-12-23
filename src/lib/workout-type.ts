import { type MusclesOf } from "../data/exercise-muscles";
import { MUSCLE_GROUP, type Muscle } from "../data/muscles";
import type { Workout } from "../data/model";
import type { IsSportId } from "../data/sport";

/**
 * What a workout trained, as the calendar colours it: legs, push, pull, a mix
 * of them, or a sport (cardio counts as one). The order is the order the
 * calendar's menu lists them in.
 */
export const WORKOUT_TYPES = [
  "legs",
  "push",
  "pull",
  "mixed",
  "sport",
] as const;
export type WorkoutType = (typeof WORKOUT_TYPES)[number];

/** The part of a workout one type needs before the workout is called that. */
const CLEAR_SHARE = 0.55;

type Part = "legs" | "push" | "pull";

/** Which part a muscle belongs to; the core goes with any of them. */
function partOf(muscle: Muscle): Part | null {
  switch (muscle) {
    case "triceps":
      return "push";
    case "biceps":
    case "brachialis":
    case "forearms":
    case "rearDelts":
      return "pull";
  }
  switch (MUSCLE_GROUP[muscle]) {
    case "Legs":
    case "Glutes":
      return "legs";
    case "Chest":
    case "Shoulders":
      return "push";
    case "Back":
      return "pull";
    default:
      return null;
  }
}

/**
 * The type of one workout, from its checked sets and the muscles they train.
 * Each set counts once, split over the parts its exercise trains, so an
 * exercise with many muscles weighs no more than one with few.
 */
export function workoutType(
  workout: Pick<Workout, "exercises">,
  musclesOf: MusclesOf,
  isSportId: IsSportId,
): WorkoutType {
  const load: Record<Part, number> = { legs: 0, push: 0, pull: 0 };
  let sets = 0;
  for (const exercise of workout.exercises) {
    if (isSportId(exercise.exerciseId)) continue;
    const done = exercise.sets.filter(
      (set) => set.done && set.measure !== "cardio",
    ).length;
    const parts: Record<Part, number> = { legs: 0, push: 0, pull: 0 };
    let all = 0;
    for (const [muscle, level] of Object.entries(
      musclesOf(exercise.exerciseId),
    ) as [Muscle, number][]) {
      const part = partOf(muscle);
      if (!part) continue;
      parts[part] += level;
      all += level;
    }
    sets += done;
    if (!all) continue;
    for (const part of ["legs", "push", "pull"] as const)
      load[part] += (done * parts[part]) / all;
  }
  if (!sets) return "sport";
  const total = load.legs + load.push + load.pull;
  for (const part of ["legs", "push", "pull"] as const)
    if (total > 0 && load[part] / total >= CLEAR_SHARE) return part;
  return "mixed";
}

/** The types trained each day, the day's first workout first. */
export function typesByDay(
  workouts: readonly { id: string; date: string }[],
  typeOf: ReadonlyMap<string, WorkoutType>,
) {
  const days = new Map<string, WorkoutType[]>();
  for (const { id, date } of workouts) {
    const type = typeOf.get(id);
    if (!type) continue;
    const day = days.get(date);
    if (!day) days.set(date, [type]);
    else if (!day.includes(type)) day.push(type);
  }
  return days;
}

/** How many workouts of each type, only the types there are, in menu order. */
export function typeCounts(
  ids: readonly string[],
  typeOf: ReadonlyMap<string, WorkoutType>,
) {
  return WORKOUT_TYPES.map((type) => ({
    type,
    count: ids.filter((id) => typeOf.get(id) === type).length,
  })).filter(({ count }) => count > 0);
}

/**
 * The class that colours a trained day: its first type, or the type the menu
 * holds out; a day without that one steps back.
 */
export function dayTypeClass(
  types: readonly WorkoutType[] | undefined,
  only: WorkoutType | null,
) {
  if (!types?.length) return "";
  if (only) return types.includes(only) ? ` type-${only}` : " is-other-type";
  return ` type-${types[0]}`;
}
