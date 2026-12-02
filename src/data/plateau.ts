// Lifts that stand still (v6 F4): a lift whose best estimated 1RM has not
// risen in its last 3 or more sessions, with a step-rounded suggestion.
// Pure, so it is tested (tests/plateau.test.ts).
import type { Plan, RecordDoc, WorkoutSet } from "./model";
import { exerciseSessions } from "./exercise-records";
import { exerciseOverview } from "./exercise-overview";
import { completedWorkouts, routines as routineRecords } from "./selectors";
import { daysBetween } from "../lib/dates";
import { formatWeight, getWeightUnit } from "../lib/units";
import { t } from "../i18n";

type Records = Record<string, RecordDoc> | readonly RecordDoc[];

/** A stall: at least this many sessions without a better estimated 1RM. */
export const STALL_SESSIONS = 3;
/** Over this many sessions since the best, deload: take 10 % off and build up. */
export const DELOAD_AFTER = 4;
const EPSILON = 1e-6;

export type StalledLift = {
  exerciseId: string;
  name: string;
  /** The best set, the one the stall stands on. */
  best: WorkoutSet;
  /** Sessions since and including the best one. */
  sessions: number;
  /** Whole weeks from the best session to today. */
  weeks: number;
  action: "deload10" | "doubleProgression";
  /** deload10: the next weight, −10 % rounded down to the step. */
  deloadKg?: number;
  /** doubleProgression: the sets and top of the range, then the next weight. */
  sets?: number;
  top?: number;
  nextKg?: number;
};

/** The rep range the plan's routines give an exercise, if any. */
function rangeOf(records: Records, exerciseId: string) {
  for (const r of routineRecords(records))
    for (const e of r.payload.exercises)
      if (e.exerciseId === exerciseId && e.repRange) return e.repRange;
  return null;
}

/**
 * The plan's weighted lifts that stand still, the longest stall first. A
 * stall counts the sessions since the one with the best estimated 1RM (that
 * one included); over DELOAD_AFTER sessions after it, the suggestion is to
 * take 10 % off and build up again, else double progression: reach the top
 * of the rep range in every set, then add a step.
 */
export function stalledLifts(
  records: Records,
  plan: Pick<Plan, "startDate" | "endDate">,
  today: string,
  stepFor: (exerciseId: string) => number = () => 2.5,
): StalledLift[] {
  const end = today < plan.endDate ? today : plan.endDate;
  const ids = new Map<string, string>();
  for (const { payload } of completedWorkouts(records)) {
    if (payload.date < plan.startDate || payload.date > end) continue;
    for (const e of payload.exercises) ids.set(e.exerciseId, e.name);
  }
  const out: StalledLift[] = [];
  for (const [exerciseId, name] of ids) {
    const overview = exerciseOverview(
      exerciseSessions(records, exerciseId).filter((s) => s.date <= today),
      null,
    );
    if (!overview || overview.kind !== "weighted") continue;
    const list = overview.sessions.filter((s) => s.strength);
    if (list.length < STALL_SESSIONS) continue;
    let bestIndex = 0;
    list.forEach((s, i) => {
      if (s.strength!.shown > list[bestIndex].strength!.shown + EPSILON)
        bestIndex = i;
    });
    const sessions = list.length - bestIndex;
    if (sessions < STALL_SESSIONS) continue;
    const bestSession = list[bestIndex];
    const best = bestSession.top;
    const step = stepFor(exerciseId);
    const weight = best.weight ?? 0;
    const base = {
      exerciseId,
      name,
      best,
      sessions,
      weeks: Math.floor(daysBetween(bestSession.date, today) / 7),
    };
    if (sessions - 1 > DELOAD_AFTER)
      out.push({
        ...base,
        action: "deload10",
        deloadKg: Math.floor((weight * 0.9) / step + EPSILON) * step,
      });
    else {
      const range = rangeOf(records, exerciseId);
      out.push({
        ...base,
        action: "doubleProgression",
        sets: list.at(-1)!.main.length,
        top: range?.max ?? (best.reps ?? 0) + 2,
        nextKg: weight + step,
      });
    }
  }
  return out.sort(
    (a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name),
  );
}

/** "Kör till 3 × 12, sedan 26 kg": a double-progression stall's next step. */
export function stallNextText(lift: StalledLift, unit = getWeightUnit()) {
  if (lift.action !== "doubleProgression") return "";
  return t("muscle.stallNext", {
    sets: lift.sets ?? 0,
    top: lift.top ?? 0,
    kg: formatWeight(lift.nextKg ?? 0, unit),
  });
}
