// Framsteg's "Nyckeltal" (v6 D1): workouts, working sets and records in the
// last 4 or 12 weeks, each against as many weeks before. Pure, so it is
// tested (tests/progress-helpers.test.ts).
import type { RecordDoc } from "./model";
import { completedWorkouts } from "./selectors";
import { historyPeriod, summarize } from "./summary";

export type KeyStatsWeeks = 4 | 12;

export type KeyStats = {
  period: ReturnType<typeof historyPeriod>;
  workouts: number;
  /** Workouts against the weeks before: positive is more. */
  workoutsDelta: number;
  /** Checked working sets (a set and its drops count once, cardio none). */
  sets: number;
  setsDelta: number;
  /** Records set in the period. */
  records: number;
};

export function keyStats(
  records: Record<string, RecordDoc> | readonly RecordDoc[],
  ranked: readonly { date: string }[],
  now: string,
  weeks: KeyStatsWeeks,
): KeyStats {
  const period = historyPeriod(`${weeks}w`, now);
  const done = completedWorkouts(records).map((r) => r.payload);
  const within = (start: string, end: string) =>
    done.filter(({ date }) => date >= start && date <= end);
  const current = summarize(within(period.start, period.end), period.days, now);
  const previous = summarize(
    within(period.previousStart, period.previousEnd),
    period.previousDays,
    now,
  );
  return {
    period,
    workouts: current.workouts,
    workoutsDelta: current.workouts - previous.workouts,
    sets: current.workingSets,
    setsDelta: current.workingSets - previous.workingSets,
    records: ranked.filter(
      ({ date }) => date >= period.start && date <= period.end,
    ).length,
  };
}
