// "Nuvarande 1RM": how strong the lifter is now, rather than how the last
// session went. A calm session (a lighter load, fewer reps) says little about
// the one-rep max, and the max itself holds for weeks, so the current value is
// the best estimate of the last 30 days. A set logged as easy (4 or more reps
// in reserve) is left out: Epley underestimates it. A set without RIR counts
// as before, so with RIR switched off the window alone keeps a calm session
// from pulling the value down. Pure, so it is tested
// (tests/current-strength.test.ts).
import type { WorkoutSet } from "./model";
import { daysBetween } from "../lib/dates";
import { rirOf } from "../lib/rir";

/** The window "now" looks back over, today included. */
export const CURRENT_DAYS = 30;
/** Reps in reserve from which a set counts as easy and is left out. */
export const EASY_RIR = 4;

/** A set logged as easy: 4 or more reps in reserve. Without RIR it is not. */
export const isEasySet = (set: Pick<WorkoutSet, "rir" | "rirHigh">) =>
  (rirOf(set) ?? 0) >= EASY_RIR;

/** A dated estimate: a session's best, or the current value with the day it was lifted. */
export type DatedValue = { date: string; value: number };

/**
 * The best value from `date` and the `CURRENT_DAYS - 1` days before it, with
 * the day of the session it came from. Null when none of `items` falls in the
 * window. `items` are sessions' bests in any order; null values are skipped.
 */
export function bestInWindow(
  items: readonly { date: string; value: number | null }[],
  date: string,
): DatedValue | null {
  let best: DatedValue | null = null;
  for (const item of items) {
    if (item.value === null) continue;
    const ago = daysBetween(item.date, date);
    if (ago < 0 || ago >= CURRENT_DAYS) continue;
    if (
      !best ||
      item.value > best.value ||
      (item.value === best.value && item.date > best.date)
    )
      best = { date: item.date, value: item.value };
  }
  return best;
}

/** The current value on `today`, and whether it is older than the window. */
export type CurrentValue = DatedValue & {
  /**
   * True when nothing in the last 30 days counts: the value is the last one
   * known, on the day of its last session, and `date` says when it was lifted.
   */
  stale: boolean;
};

/**
 * The current value on `today`: the best of the last 30 days. Without a
 * session in them, the value as it stood on the last session that counted,
 * marked stale. Null with no session at all.
 */
export function currentValue(
  items: readonly { date: string; value: number | null }[],
  today: string,
): CurrentValue | null {
  const now = bestInWindow(items, today);
  if (now) return { ...now, stale: false };
  let last: string | null = null;
  for (const item of items)
    if (
      item.value !== null &&
      item.date <= today &&
      (!last || item.date > last)
    )
      last = item.date;
  if (!last) return null;
  const then = bestInWindow(items, last);
  return then && { ...then, stale: true };
}
