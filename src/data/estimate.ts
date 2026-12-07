import { type WorkoutSet, validSet } from "./model";
import { hasExtraWeight } from "../lib/set-load";
import { rirOf } from "../lib/rir";

/** Epley is trusted up to this many reps; a longer set gives no estimate. */
const MAX_REPS = 10;

/**
 * The reps Epley counts for a set: its reps plus its reps in reserve when it
 * has one (8 reps with 2 left is a 10-rep max), at most 10. A set of more than
 * 10 reps gives none. Without RIR it is the reps alone, as before RIR
 * counted; a legacy "3 or more" counts as 3.
 */
export function estimateReps(s: Pick<WorkoutSet, "reps" | "rir" | "rirHigh">) {
  if (!s.reps || s.reps > MAX_REPS) return null;
  return Math.min(MAX_REPS, s.reps + (rirOf(s) ?? 0));
}

/** Estimated one-rep max (Epley, see estimateReps) of a weighted set, in kg; otherwise null. */
export function estimate(s: WorkoutSet) {
  const reps = estimateReps(s);
  return s.measure !== "seconds" &&
    s.measure !== "cardio" &&
    validSet(s) &&
    s.load === "weight" &&
    s.weight &&
    reps
    ? s.weight * (1 + reps / 30)
    : null;
}

/**
 * Estimated one-rep max (Epley, see estimateReps) of the whole load a set
 * moved, in kg: a weighted set's weight, or for a bodyweight set the
 * bodyweight logged with it plus any added weight, minus any assistance.
 * Null for a bodyweight set logged without a bodyweight, so sessions with
 * different added weight can be compared only once the bodyweight is known.
 */
export function loadEstimate(s: WorkoutSet) {
  const weighted = estimate(s);
  if (weighted !== null) return weighted;
  const body = s.bodyWeightKg;
  const reps = estimateReps(s);
  if (
    !body ||
    s.measure === "seconds" ||
    s.measure === "cardio" ||
    !validSet(s) ||
    !reps
  )
    return null;
  const total =
    s.load === "bodyweight"
      ? body + (hasExtraWeight(s) ? (s.weight ?? 0) : 0)
      : s.load === "assisted"
        ? body - (s.weight ?? 0)
        : 0;
  return total > 0 ? total * (1 + reps / 30) : null;
}

/** A load that is the lifter's own body: plain, with added weight, or assisted. */
export const isBodyLoad = (s: WorkoutSet) =>
  s.load === "bodyweight" || s.load === "assisted";
