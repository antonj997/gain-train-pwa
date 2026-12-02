import test from "node:test";
import assert from "node:assert/strict";
import type { WorkoutSet } from "../src/data/model";
import type { ExerciseSession } from "../src/data/exercise-records";
import { exerciseOverview } from "../src/data/exercise-overview";
import { compareSessions, sessionBox } from "../src/lib/session-compare";
import { getLanguage, setCurrentLanguage } from "../src/i18n";

let n = 0;
const kg = (weight: number, reps: number, extra: Partial<WorkoutSet> = {}) =>
  ({
    id: `s${++n}`,
    reps,
    weight,
    load: "weight",
    section: "working",
    done: true,
    ...extra,
  }) as WorkoutSet;
const sessions = (...list: [string, WorkoutSet[]][]): ExerciseSession[] =>
  list
    .map(([date, sets], i) => ({
      workoutId: `w${i}`,
      date,
      workoutName: "Tryckpass",
      sets,
    }))
    .reverse();
const inSwedish = (check: () => void) => {
  const before = getLanguage();
  setCurrentLanguage("sv");
  try {
    check();
  } finally {
    setCurrentLanguage(before);
  }
};

const four = (weight: number, reps: number) =>
  [1, 2, 3, 4].map(() => kg(weight, reps));

test("4 × 80 × 6 against 4 × 82.5 × 5: +1 rep, −2.5 kg, 1RM the same", () =>
  inSwedish(() => {
    const overview = exerciseOverview(
      sessions(["2026-11-12", four(82.5, 5)], ["2026-11-17", four(80, 6)]),
      null,
    )!;
    const [before, now] = overview.sessions;
    const { chips } = compareSessions(now, before);
    assert.deepEqual(
      chips.map((c) => c.text.replace(/\u00a0/g, " ")),
      ["+1 rep", "−2,5 kg", "1RM lika"],
    );
    assert.deepEqual(
      chips.map((c) => c.tone),
      ["up", "down", "neutral"],
    );
    const box = sessionBox(now);
    assert.equal(box.sets.replace(/\u00a0/g, " "), "4 × 80 kg × 6");
    assert.equal(box.e1rm.replace(/\u00a0/g, " "), "≈ 96 kg 1RM");
  }));

test("a heavier session with the same reps: +2.5 kg and a higher 1RM", () =>
  inSwedish(() => {
    const overview = exerciseOverview(
      sessions(["2026-11-12", four(80, 5)], ["2026-11-17", four(82.5, 5)]),
      null,
    )!;
    const [before, now] = overview.sessions;
    assert.deepEqual(
      compareSessions(now, before).chips.map((c) => [
        c.text.replace(/\u00a0/g, " "),
        c.tone,
      ]),
      [
        ["+2,5 kg", "up"],
        ["1RM +3 kg", "up"],
      ],
    );
  }));
