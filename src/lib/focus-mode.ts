import type { Exercise, WorkoutSet } from "../data/model";
import { dropGroup, isDrop } from "../data/drops";
import { nextOpenSet } from "../data/selectors";
import { FLICK_SPEED, rubberBand } from "./swipe";
import { local, storageKeys, writeStored } from "./storage";

/**
 * The rules of the workout's focus view (FocusView.tsx): which set it shows,
 * where it goes once a set is checked and when a swipe changes exercise.
 */

export type WorkoutView = "list" | "focus";

/**
 * Every workout opens in the list. Focus is kept only for the workout it was
 * chosen in, so leaving that one and coming back does not lose it.
 */
export const readWorkoutView = (workoutId: string): WorkoutView =>
  local.getItem(storageKeys.workoutView) === workoutId ? "focus" : "list";
export const saveWorkoutView = (workoutId: string, view: WorkoutView) =>
  writeStored(storageKeys.workoutView, view === "focus" ? workoutId : null);

/** The exercise (its id in the workout) and the set in it that the view shows. */
export type FocusSpot = { exerciseId: string; setId: string | null };

type Sets = Pick<Exercise, "id" | "sets">;

/** The set an exercise opens on: its first unchecked one, else its last. */
export function openingSet({ sets }: Sets): string | null {
  const heads = sets.filter((set) => !isDrop(set));
  return (heads.find((set) => !set.done) ?? heads.at(-1))?.id ?? null;
}

/**
 * What the view shows for the spot it was left on: the same set while it is
 * there, else the exercise's own next set, else the workout's.
 */
export function focusSpot(
  exercises: readonly Exercise[],
  at: FocusSpot | null,
): FocusSpot | null {
  const here = exercises.find((ex) => ex.id === at?.exerciseId);
  if (here)
    return {
      exerciseId: here.id,
      setId: here.sets.some((set) => set.id === at!.setId)
        ? at!.setId
        : openingSet(here),
    };
  const ex =
    nextOpenSet({ exercises: exercises as Exercise[] })?.exercise ??
    exercises.at(-1);
  return ex ? { exerciseId: ex.id, setId: openingSet(ex) } : null;
}

/**
 * The spot after a set was checked: the exercise's next unchecked set (below
 * it first, then one skipped above), else the next exercise that has one,
 * starting over from the top. With everything checked it stays.
 */
export function spotAfterCheck(
  exercises: readonly Sets[],
  at: FocusSpot,
): FocusSpot {
  const index = exercises.findIndex((ex) => ex.id === at.exerciseId);
  if (index < 0) return at;
  const { sets } = exercises[index];
  const from = sets.findIndex((set) => set.id === at.setId);
  const open = (set: WorkoutSet) => !set.done && !isDrop(set);
  const next = sets.slice(from + 1).find(open) ?? sets.find(open);
  if (next) return { exerciseId: at.exerciseId, setId: next.id };
  const after = [...exercises.slice(index + 1), ...exercises.slice(0, index)];
  const other = after.find((ex) => ex.sets.some(open));
  return other ? { exerciseId: other.id, setId: openingSet(other) } : at;
}

/** The set a drop hangs under, whose check checks them all; a set is its own. */
export function headOf(sets: WorkoutSet[], setId: string | null) {
  const index = sets.findIndex((set) => set.id === setId);
  return index < 0 ? null : { index: dropGroup(sets, index).start };
}

/**
 * Whether the view can show an exercise as two numbers to step. Time, cardio
 * and "Reps + hold" have fields of their own: they keep the list's card.
 */
export const stepsInFocus = ({ sets }: Sets, hold: boolean) =>
  !hold &&
  sets.every((set) => set.measure !== "seconds" && set.measure !== "cardio");

/** Where the view sits for a finger `dx` px along: a band where nothing is next. */
export function focusOffset(
  dx: number,
  { first, last, width }: { first: boolean; last: boolean; width: number },
) {
  return (dx > 0 && first) || (dx < 0 && last)
    ? Math.sign(dx) * rubberBand(Math.abs(dx), width / 4)
    : dx;
}

/** Which way a let-go swipe goes: 1 the next exercise, −1 the one before, 0 back. */
export function swipeStep(dx: number, velocity: number) {
  const flick = Math.abs(velocity) > FLICK_SPEED && dx * velocity > 0;
  return Math.abs(dx) > 80 || (flick && Math.abs(dx) > 24)
    ? dx < 0
      ? 1
      : -1
    : 0;
}
