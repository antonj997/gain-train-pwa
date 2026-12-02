import test from "node:test";
import assert from "node:assert/strict";
import type { Plan, RecordDoc, WorkoutSet } from "../src/data/model";
import { stallNextText, stalledLifts } from "../src/data/plateau";
import { shiftDate } from "../src/lib/dates";
import { getLanguage, setCurrentLanguage } from "../src/i18n";

const OHP = "builtin:overhead-press";
const INCLINE = "builtin:incline-dumbbell-press";
const plan = {
  startDate: "2026-09-14",
  endDate: "2026-12-20",
} as Plan;
const TODAY = "2026-11-19";

let n = 0;
const workout = (
  date: string,
  exerciseId: string,
  sets: [number, number][],
): RecordDoc =>
  ({
    id: `w${++n}`,
    kind: "workout",
    revision: 1,
    localVersion: 1,
    dirty: false,
    deleted: false,
    payload: {
      name: "Tryckpass",
      date,
      duration: null,
      startedAt: null,
      status: "completed",
      exercises: [
        {
          id: `e${n}`,
          exerciseId,
          name: exerciseId,
          sets: sets.map(([weight, reps], i): WorkoutSet => ({
            id: `s${n}-${i}`,
            weight,
            reps,
            load: "weight",
            section: "working",
            done: true,
          })),
        },
      ],
    },
  }) as RecordDoc;
const weekly = (from: string, count: number) =>
  Array.from({ length: count }, (_, i) => shiftDate(from, 7 * i));
const step = (id: string) => (id === INCLINE ? 2 : 2.5);

test("an overhead press at 40 × 8 for 9 weeks: take off 10 %, to the step", () => {
  const records = weekly("2026-09-17", 10).map((d) =>
    workout(d, OHP, [
      [40, 8],
      [40, 7],
      [40, 6],
    ]),
  );
  const [lift] = stalledLifts(records, plan, TODAY, step);
  assert.equal(lift.exerciseId, OHP);
  assert.equal(lift.action, "deload10");
  assert.equal(lift.deloadKg, 35);
  assert.equal(lift.weeks, 9);
  assert.equal(lift.best.weight, 40);
  assert.equal(lift.best.reps, 8);
});

test("an incline dumbbell press at 24 × 10 over 5 sessions: double progression", () => {
  const before = getLanguage();
  setCurrentLanguage("sv");
  try {
    const records = weekly("2026-10-22", 5).map((d) =>
      workout(d, INCLINE, [
        [24, 10],
        [24, 9],
        [24, 8],
      ]),
    );
    const [lift] = stalledLifts(records, plan, TODAY, step);
    assert.equal(lift.action, "doubleProgression");
    assert.equal(lift.sessions, 5);
    assert.equal(
      stallNextText(lift, "kg").replace(/\u00a0/g, " "),
      "Kör till 3 × 12, sedan 26 kg",
    );
  } finally {
    setCurrentLanguage(before);
  }
});

test("two sessions, or a lift still improving, give nothing", () => {
  assert.deepEqual(
    stalledLifts(
      weekly("2026-11-05", 2).map((d) => workout(d, OHP, [[40, 8]])),
      plan,
      TODAY,
      step,
    ),
    [],
  );
  assert.deepEqual(
    stalledLifts(
      weekly("2026-10-01", 5).map((d, i) => workout(d, OHP, [[40 + i, 8]])),
      plan,
      TODAY,
      step,
    ),
    [],
  );
});
