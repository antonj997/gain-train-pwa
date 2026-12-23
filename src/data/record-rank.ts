// Ranked records for History: one record per exercise per workout, by what
// matters most, and one badge per workout with their count. Pure, so it is
// tested (tests/record-rank.test.ts).
//
// Three kinds, strongest first:
// 1. heaviest: more weight than any earlier set of the exercise with the same
//    kind of load (a weight, or added weight on bodyweight). Drops count,
//    warm-ups do not.
// 2. reps: more reps at a load done before than ever at that load: the same
//    weight, added weight or assistance, or plain bodyweight. Working sets
//    only (no warm-ups, cool-downs or drops), reps not holds.
// 3. e1rm: a higher estimated one-rep max (Epley, at most 10 reps) than any
//    earlier working set. It is an estimate, so it is shown more quietly.
//    A set that another one matched or beat on both weight and reps (an
//    earlier session's, or an earlier or better one in the same workout)
//    holds none: 32 kg × 8 after 32 kg × 12 is no record, though the
//    estimate leaves out sets of more than 10 reps.
// Each needs something earlier to beat: an exercise's first session holds no
// record. Sets with no load ("none"), timed holds and cardio hold none.
//
// History and the workout screen share it: the workout's live record mark and
// the Finish sheet's record pills use liveRankedRecords below.
import {
  validSet,
  type RecordDoc,
  type Workout,
  type WorkoutRecord,
  type WorkoutSet,
} from "./model";
import { isDrop } from "./drops";
import { estimate } from "./estimate";
import { completedWorkouts, sortWorkoutsNewest } from "./selectors";
import { perLog } from "./shared-records";
import { hasExtraWeight } from "../lib/set-load";
import { t, type MessageKey } from "../i18n";

/** The record kinds, strongest first. */
export const RECORD_KINDS = ["heaviest", "reps", "e1rm"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

/** One exercise's records in one workout. */
export type RankedRecord = {
  exerciseId: string;
  /** The exercise's name as it is called now (its latest session). */
  name: string;
  workoutId: string;
  date: string;
  /** Every kind it set, strongest first; never empty. */
  kinds: RecordKind[];
  /** kinds[0]: the one the workout shows. */
  top: RecordKind;
  /** The set that holds the top record: the first one that did. */
  set: WorkoutSet;
};

/** A workout's single record badge: how many records, and whether only estimates. */
export type RecordBadge = {
  /** Exercises with a record. */
  count: number;
  /** The strongest kind among them. */
  top: RecordKind;
  /** True when every record is an e1RM one: the badge is quieter. */
  quiet: boolean;
};

const EPSILON = 1e-6;
const rank = (kind: RecordKind) => RECORD_KINDS.indexOf(kind);

/** The kind of lifted load a heaviest record compares within, or null. */
const liftedKind = (set: WorkoutSet): "weight" | "extra" | null =>
  set.measure === "seconds" || set.measure === "cardio" || !set.weight
    ? null
    : set.load === "weight"
      ? "weight"
      : hasExtraWeight(set)
        ? "extra"
        : null;

/** The load a rep record is counted at, as a key, or null when it has none. */
function repsKey(set: WorkoutSet): string | null {
  if (
    set.measure === "seconds" ||
    set.measure === "cardio" ||
    set.section !== "working" ||
    isDrop(set) ||
    !set.reps
  )
    return null;
  // Weights are kg to the gram; pounds are stored that way too.
  const grams = Math.round((set.weight ?? 0) * 1000);
  if (set.load === "weight") return "w" + grams;
  if (set.load === "assisted") return "a" + grams;
  if (set.load === "bodyweight")
    return hasExtraWeight(set) ? "x" + grams : "bw";
  return null;
}

const e1rmOf = (set: WorkoutSet) =>
  set.section === "working" && !isDrop(set) ? estimate(set) : null;

/** An exercise's bests over the finished workouts read so far. */
type Running = {
  heaviest: { weight?: number; extra?: number };
  reps: Map<string, number>;
  e1rm: number | null;
  /**
   * The weighted working sets, any reps, that an e1rm must not trail: only
   * those no other one matches on both weight and reps.
   */
  lifts: Lift[];
};

const newRunning = (): Running => ({
  heaviest: {},
  reps: new Map(),
  e1rm: null,
  lifts: [],
});

type Lift = { weight: number; reps: number };

/** A weighted working set's weight and reps, any number of reps, or null. */
const liftOf = (set: WorkoutSet): Lift | null =>
  set.measure !== "seconds" &&
  set.measure !== "cardio" &&
  set.section === "working" &&
  !isDrop(set) &&
  set.load === "weight" &&
  set.weight &&
  set.reps
    ? { weight: set.weight, reps: set.reps }
    : null;

/** True when `other` did at least as much weight and as many reps. */
const matches = (other: Lift, lift: Lift) =>
  other.weight > lift.weight - EPSILON && other.reps >= lift.reps;

/** The checked, valid sets of each exercise, in the order they came. */
function setsByExercise(workout: Workout) {
  const found = new Map<string, { name: string; sets: WorkoutSet[] }>();
  for (const exercise of workout.exercises) {
    const sets = exercise.sets.filter((set) => set.done && validSet(set));
    if (!sets.length) continue;
    const group = found.get(exercise.exerciseId);
    if (group) group.sets.push(...sets);
    else found.set(exercise.exerciseId, { name: exercise.name, sets });
  }
  return found;
}

/** The heaviest set per kind of load, the first one on a tie. */
function heaviestSets(sets: readonly WorkoutSet[]) {
  const top: { weight?: WorkoutSet; extra?: WorkoutSet } = {};
  for (const set of sets) {
    const kind = set.section === "warmup" ? null : liftedKind(set);
    if (kind && (!top[kind] || set.weight! > top[kind]!.weight! + EPSILON))
      top[kind] = set;
  }
  return top;
}

/** The records a workout's sets hold against the bests before it. */
function recordsAgainst(before: Running, sets: readonly WorkoutSet[]) {
  const lifts = sets.map(liftOf);
  // Matched or beaten on weight and reps by an earlier session's set, an
  // earlier set today, or a strictly better one later today.
  const trails = (index: number) => {
    const lift = lifts[index]!;
    return (
      before.lifts.some((other) => matches(other, lift)) ||
      lifts.some(
        (other, at) =>
          !!other &&
          at !== index &&
          matches(other, lift) &&
          (at < index ||
            other.weight > lift.weight + EPSILON ||
            other.reps > lift.reps),
      )
    );
  };
  const hits = new Map<RecordKind, WorkoutSet>();
  const hit = (kind: RecordKind, set: WorkoutSet) => {
    if (!hits.has(kind)) hits.set(kind, set);
  };
  for (const [index, set] of sets.entries()) {
    const key = repsKey(set);
    const best = key ? before.reps.get(key) : undefined;
    if (best !== undefined && set.reps! > best) hit("reps", set);
    const e1rm = before.e1rm === null ? null : e1rmOf(set);
    if (e1rm !== null && e1rm > before.e1rm! + EPSILON && !trails(index)) {
      const current = hits.get("e1rm");
      if (!current || e1rm > (estimate(current) ?? 0) + EPSILON)
        hits.set("e1rm", set);
    }
  }
  const top = heaviestSets(sets);
  for (const kind of ["weight", "extra"] as const) {
    const best = before.heaviest[kind];
    const set = top[kind];
    if (set && best !== undefined && set.weight! > best + EPSILON)
      hit("heaviest", set);
  }
  return hits;
}

/** Adds a finished workout's sets to the exercise's bests. */
function addToBests(state: Running, sets: readonly WorkoutSet[]) {
  for (const set of sets) {
    const key = repsKey(set);
    if (key) state.reps.set(key, Math.max(state.reps.get(key) ?? 0, set.reps!));
    const e1rm = e1rmOf(set);
    if (e1rm !== null) state.e1rm = Math.max(state.e1rm ?? 0, e1rm);
    const lift = liftOf(set);
    // Whatever a set matches, one at least as good on both matches too.
    const covers = (a: Lift, b: Lift) =>
      a.weight >= b.weight && a.reps >= b.reps;
    if (lift && !state.lifts.some((other) => covers(other, lift))) {
      state.lifts = state.lifts.filter((other) => !covers(lift, other));
      state.lifts.push(lift);
    }
  }
  const top = heaviestSets(sets);
  for (const kind of ["weight", "extra"] as const)
    if (top[kind])
      state.heaviest[kind] = Math.max(
        state.heaviest[kind] ?? 0,
        top[kind]!.weight!,
      );
}

/** One exercise's record in one workout, or null when it set none. */
function rankedRecord(
  workout: { id: string; payload: Workout },
  exerciseId: string,
  name: string,
  hits: ReadonlyMap<RecordKind, WorkoutSet>,
): RankedRecord | null {
  const kinds = RECORD_KINDS.filter((kind) => hits.has(kind));
  if (!kinds.length) return null;
  return {
    exerciseId,
    name,
    workoutId: workout.id,
    date: workout.payload.date,
    kinds,
    top: kinds[0],
    set: hits.get(kinds[0])!,
  };
}

/**
 * Every record in the finished workouts, oldest first: for each exercise in
 * each workout, the kinds it set against every earlier finished workout. A
 * later workout that beat it again does not take it away.
 */
export function rankedRecords(
  records: Record<string, RecordDoc> | readonly RecordDoc[],
): readonly RankedRecord[] {
  return rankAllOf(records);
}

function rankAll(
  records: Record<string, RecordDoc> | readonly RecordDoc[],
): RankedRecord[] {
  const running = new Map<string, Running>();
  const names = new Map<string, string>();
  const events: RankedRecord[] = [];
  for (const record of completedWorkouts(records).reverse())
    for (const [exerciseId, { name, sets }] of setsByExercise(record.payload)) {
      let state = running.get(exerciseId);
      if (!state) running.set(exerciseId, (state = newRunning()));
      names.set(exerciseId, name);
      const event = rankedRecord(
        record,
        exerciseId,
        name,
        recordsAgainst(state, sets),
      );
      if (event) events.push(event);
      addToBests(state, sets);
    }
  for (const event of events) event.name = names.get(event.exerciseId)!;
  return events;
}
// History, Progress and each opened workout read the same log.
const rankAllOf = perLog(rankAll);

/** The records one finished workout set, in the order its exercises came. */
export function workoutRecords(
  records: Record<string, RecordDoc> | readonly RecordDoc[],
  workoutId: string,
): RankedRecord[] {
  return rankedRecords(records).filter(
    (event) => event.workoutId === workoutId,
  );
}

/**
 * The records a workout holds so far, as if it were finished now: for the
 * workout screen while it runs (the record mark on a checked set, the Finish
 * sheet's pills) or while a finished one is edited. Only its checked, valid
 * sets count; earlier finished workouts are what it beats, as in History.
 *
 * It runs on every typed digit, so the earlier workouts' bests are read once
 * per log and exercise (`bestsBefore`), and only this workout is compared.
 */
export function liveRankedRecords(
  records: Record<string, RecordDoc> | readonly RecordDoc[],
  workout: { id: string; payload: Workout },
): RankedRecord[] {
  const asFinished: WorkoutRecord = {
    id: workout.id,
    kind: "workout",
    revision: 0,
    deleted: false,
    localVersion: 0,
    dirty: false,
    payload: { ...workout.payload, status: "completed" },
  };
  const bests = bestsBefore(records)(asFinished);
  const events: RankedRecord[] = [];
  for (const [exerciseId, { name, sets }] of setsByExercise(workout.payload)) {
    const { before, laterName } = bests(exerciseId);
    const event = rankedRecord(
      workout,
      exerciseId,
      laterName ?? name,
      recordsAgainst(before, sets),
    );
    if (event) events.push(event);
  }
  return events;
}

type BestsBefore = (exerciseId: string) => {
  before: Running;
  /** What a later workout calls the exercise, or null without one. */
  laterName: string | null;
};

/**
 * Per log: each exercise's bests in the finished workouts before a workout,
 * itself left out. Kept for the last workout asked about, by what places it
 * among the others.
 */
const bestsBefore = perLog((records) => {
  let last: { key: string; bests: BestsBefore } | undefined;
  return (self: WorkoutRecord): BestsBefore => {
    const { date, completedAt, startedAt, createdAt } = self.payload;
    const key = JSON.stringify([
      self.id,
      date,
      completedAt,
      startedAt,
      createdAt,
    ]);
    if (last?.key === key) return last.bests;
    const others = completedWorkouts(records)
      .filter((record) => record.id !== self.id)
      .reverse();
    const later = others.findIndex(
      (record) => sortWorkoutsNewest(record, self) < 0,
    );
    const split = later < 0 ? others.length : later;
    const found = new Map<string, ReturnType<BestsBefore>>();
    const bests: BestsBefore = (exerciseId) => {
      let entry = found.get(exerciseId);
      if (entry) return entry;
      entry = { before: newRunning(), laterName: null };
      for (const [index, { payload }] of others.entries()) {
        if (!payload.exercises.some((ex) => ex.exerciseId === exerciseId))
          continue;
        const group = setsByExercise(payload).get(exerciseId);
        if (!group) continue;
        if (index < split) addToBests(entry.before, group.sets);
        else entry.laterName = group.name;
      }
      found.set(exerciseId, entry);
      return entry;
    };
    last = { key, bests };
    return bests;
  };
});

/** True for a record shown quietly: a rep record or an estimated 1RM, not the heaviest weight. */
export const quietRecord = (kinds: readonly RecordKind[]) =>
  kinds[0] !== "heaviest";

/** One badge per workout id: the count of records and how loud it is. */
export function recordBadges(
  events: readonly RankedRecord[],
): Map<string, RecordBadge> {
  const badges = new Map<string, RecordBadge>();
  for (const event of events) {
    const badge = badges.get(event.workoutId);
    if (!badge)
      badges.set(event.workoutId, {
        count: 1,
        top: event.top,
        quiet: event.top === "e1rm",
      });
    else {
      badge.count++;
      if (rank(event.top) < rank(badge.top)) badge.top = event.top;
      badge.quiet = badge.top === "e1rm";
    }
  }
  return badges;
}

/** The record set of each exercise, by set id, with its kinds. */
export function recordSetKinds(
  events: readonly RankedRecord[],
): Map<string, RecordKind[]> {
  return new Map(events.map((event) => [event.set.id, event.kinds]));
}

const KIND_NAMES: Record<RecordKind, MessageKey> = {
  heaviest: "records.heaviest",
  reps: "records.repRecord",
  e1rm: "records.e1rmRecord",
};
const KIND_SHORT: Record<RecordKind, MessageKey> = {
  heaviest: "records.short.heaviest",
  reps: "records.short.reps",
  e1rm: "records.short.e1rm",
};

/** The kind's name: "Heaviest weight", "Rep record", "Est. 1RM record". */
export const recordKindName = (kind: RecordKind) => t(KIND_NAMES[kind]);
/** The kind on a set's chip: "Record", "Reps", "e1RM". */
export const recordKindShort = (kind: RecordKind) => t(KIND_SHORT[kind]);
/** "Heaviest weight · Rep record": the kinds, strongest first. */
export const rankedKindsText = (kinds: readonly RecordKind[]) =>
  kinds.map(recordKindName).join(" · ");
/** "Record: Heaviest weight · Rep record", for screen readers and titles. */
export const rankedKindsLabel = (kinds: readonly RecordKind[]) =>
  t("records.prLabel", { kinds: rankedKindsText(kinds) });
/** "2 records", "1 record": the workout's badge. */
export const recordBadgeText = (badge: Pick<RecordBadge, "count">) =>
  t("records.count", { count: badge.count });
