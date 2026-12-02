// Sets per muscle for the volume card (v6 §D11): Framsteg (D1) and plan
// status (F3) show the same groups, the plan editor's "Planerad vecka" (F1)
// the planned week. Pure, so it is tested (tests/muscle-volume.test.ts).
import type { Plan, RecordDoc, Routine, WorkoutSet } from "./model";
import { VOLUME_GROUPS, type Muscle } from "./muscles";
import type { MuscleGroup } from "./muscle-sets";
import { WEEKLY_SET_GUIDE } from "./muscle-sets";
import type { MusclesOf } from "./exercise-muscles";
import { hardSetsPerMuscle, sportMuscles, type MuscleSets } from "./muscle-map";
import { sportIdsLookup } from "./sport";
import { isDrop } from "./drops";
import { activePlans, planDay, plannedFor } from "./plans";
import { phaseWeek } from "./phase";
import { toHalfSet } from "./plan-status";
import { completedWorkouts, routines as routineRecords } from "./selectors";
import { shiftDate, weekStart } from "../lib/dates";

export type MuscleVolumeRow = {
  muscle: Muscle;
  /** Hard sets done. */
  done: number;
  /** Hard sets planned. */
  plan: number;
  /** A minor muscle: drawn on the map, never judged against 10–20. */
  minor: boolean;
};

export type GroupRow = {
  group: MuscleGroup;
  /** Whether the group has main muscles judged against 10–20 (all but Core). */
  judged: boolean;
  /** The main muscles' hard sets summed ("Axlar 12,5"). */
  sum: number;
  /** The main muscles' planned sets summed. */
  planSum: number;
  /** Main muscles at 10–20 done. */
  inside: number;
  /** The number of main muscles. */
  mains: number;
  /** Every main muscle is inside 10–20. */
  allInside: boolean;
  /** Every muscle of the group, main ones first, then the minor ones. */
  muscles: MuscleVolumeRow[];
};

const isInside = (sets: number) =>
  sets >= WEEKLY_SET_GUIDE.min && sets <= WEEKLY_SET_GUIDE.max;

/**
 * The volume card's rows from the hard sets done and planned per muscle.
 * Rows come in display order: judged groups with anything done or planned,
 * by planned sets per main muscle (lowest first), then by done; then the
 * judged groups with 0 done and 0 planned on every main muscle (listed in
 * `collapsed`, the card folds them into one row, R5-1); then Core.
 */
export function muscleVolume(
  done: MuscleSets,
  plan: MuscleSets,
): { rows: GroupRow[]; collapsed: MuscleGroup[] } {
  const rows = VOLUME_GROUPS.map(({ group, main, minor }): GroupRow => {
    const sum = main.reduce((total, m) => total + (done[m] ?? 0), 0);
    const planSum = main.reduce((total, m) => total + (plan[m] ?? 0), 0);
    const inside = main.filter((m) => isInside(done[m] ?? 0)).length;
    return {
      group,
      judged: main.length > 0,
      sum,
      planSum,
      inside,
      mains: main.length,
      allInside: main.length > 0 && inside === main.length,
      muscles: [
        ...main.map((muscle) => ({
          muscle,
          done: done[muscle] ?? 0,
          plan: plan[muscle] ?? 0,
          minor: false,
        })),
        ...minor.map((muscle) => ({
          muscle,
          done: done[muscle] ?? 0,
          plan: plan[muscle] ?? 0,
          minor: true,
        })),
      ],
    };
  });
  const empty = (row: GroupRow) =>
    row.muscles.every((m) => m.minor || (m.done === 0 && m.plan === 0));
  const judged = rows.filter((r) => r.judged);
  const shown = judged
    .filter((r) => !empty(r))
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        a.row.planSum / a.row.mains - b.row.planSum / b.row.mains ||
        a.row.sum / a.row.mains - b.row.sum / b.row.mains ||
        a.index - b.index,
    )
    .map(({ row }) => row);
  const folded = judged.filter(empty);
  return {
    rows: [...shown, ...folded, ...rows.filter((r) => !r.judged)],
    collapsed: folded.map((r) => r.group),
  };
}

/** A routine set that counts as planned work: a working set, not a drop or cardio. */
const plannedSet = (set: WorkoutSet) =>
  set.section === "working" && !isDrop(set) && set.measure !== "cardio";

/**
 * The planned hard sets per muscle in one plan week (1 = the plan's first
 * week): each day's cell inside the period that is a routine adds its working
 * sets × each muscle's level. Group and day-type cells plan nothing countable,
 * and neither does a routine that no longer exists.
 */
export function plannedWeekVolume(
  plan: Pick<
    Plan,
    "startDate" | "endDate" | "cycleWeeks" | "template" | "overrides"
  >,
  routines: ReadonlyMap<string, Routine>,
  week: number,
  musclesOf: MusclesOf,
): MuscleSets {
  const sets: MuscleSets = {};
  const monday = shiftDate(weekStart(plan.startDate), 7 * (week - 1));
  for (let day = 0; day < 7; day++) {
    const date = shiftDate(monday, day);
    if (date < plan.startDate || date > plan.endDate) continue;
    const { cell } = planDay(plan, date);
    const routine = cell ? routines.get(cell) : undefined;
    if (!routine) continue;
    for (const exercise of routine.exercises) {
      const count = exercise.sets.filter(plannedSet).length;
      if (!count) continue;
      const muscles = musclesOf(exercise.exerciseId);
      for (const [muscle, level] of Object.entries(muscles) as [
        Muscle,
        number,
      ][])
        sets[muscle] = (sets[muscle] ?? 0) + count * level;
    }
  }
  return sets;
}

type Records = Record<string, RecordDoc> | readonly RecordDoc[];

/** Hard sets per muscle to the half set; muscles without any are left out. */
function halves(sets: Map<Muscle, number> | MuscleSets): MuscleSets {
  const out: MuscleSets = {};
  const entries =
    sets instanceof Map
      ? [...sets.entries()]
      : (Object.entries(sets) as [Muscle, number][]);
  for (const [muscle, value] of entries) {
    const rounded = toHalfSet(value);
    if (rounded > 0) out[muscle] = rounded;
  }
  return out;
}

/** Hard sets per muscle done in the Monday-to-Sunday week that holds `today`. */
export function weekDoneVolume(
  records: Records,
  today: string,
  musclesOf: MusclesOf,
): MuscleSets {
  const from = weekStart(today);
  const to = shiftDate(from, 6);
  const workouts = completedWorkouts(records)
    .map((r) => r.payload)
    .filter((w) => w.date >= from && w.date <= to);
  return halves(hardSetsPerMuscle(workouts, musclesOf));
}

/**
 * The muscles the sports of the week holding `today` train (v6 §D13): the
 * week map shows them as trained; the numbers above never count them.
 */
export function weekSportMuscles(
  records: Records,
  today: string,
  musclesOf: MusclesOf,
): Set<Muscle> {
  const from = weekStart(today);
  const to = shiftDate(from, 6);
  const workouts = completedWorkouts(records)
    .map((r) => r.payload)
    .filter((w) => w.date >= from && w.date <= to);
  return sportMuscles(workouts, musclesOf, sportIdsLookup(records));
}

/** The routines by id, for plannedWeekVolume. */
export const routinesById = (records: Records) =>
  new Map(routineRecords(records).map((r) => [r.id, r.payload]));

/** A plan's planned week (1 = its first), to the half set. */
export const planWeekVolume = (
  plan: Plan,
  records: Records,
  week: number,
  musclesOf: MusclesOf,
) => halves(plannedWeekVolume(plan, routinesById(records), week, musclesOf));

/**
 * The planned week of the plan running today (D1: Framsteg shows its plan
 * as an outline), or null without one.
 */
export function weekPlanVolume(
  records: Records,
  today: string,
  musclesOf: MusclesOf,
): MuscleSets | null {
  const plan = plannedFor(activePlans(records), today)?.plan;
  const week = plan ? phaseWeek(plan, today)?.week : undefined;
  return plan && week ? planWeekVolume(plan, records, week, musclesOf) : null;
}
