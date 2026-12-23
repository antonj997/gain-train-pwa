import assert from "node:assert/strict";
import test from "node:test";
import type { ExerciseMuscles } from "../src/data/muscles.ts";
import {
  dayTypeClass,
  typeCounts,
  typesByDay,
  workoutType,
  type WorkoutType,
} from "../src/lib/workout-type.ts";

const MUSCLES: Record<string, ExerciseMuscles> = {
  bench: { chest: 1, frontDelts: 0.5, triceps: 0.5 },
  press: { frontDelts: 1, triceps: 0.5 },
  row: { upperBack: 1, lats: 1, biceps: 0.5 },
  squat: { quads: 1, glutes: 1, abs: 0.5 },
  plank: { abs: 1 },
};
const workout = (sets: Record<string, number>, done = true) =>
  ({
    exercises: Object.entries(sets).map(([exerciseId, count]) => ({
      exerciseId,
      sets: Array.from({ length: count }, () => ({
        done,
        measure: exerciseId === "run" ? "cardio" : "reps",
      })),
    })),
  }) as unknown as Parameters<typeof workoutType>[0];
const typeOf = (sets: Record<string, number>, done = true) =>
  workoutType(
    workout(sets, done),
    (id) => MUSCLES[id] ?? {},
    (id) => id === "ski",
  );

test("a workout is what most of its checked sets trained", () => {
  assert.equal(typeOf({ bench: 4, press: 3 }), "push");
  assert.equal(typeOf({ row: 6, bench: 2 }), "pull");
  assert.equal(typeOf({ squat: 5, plank: 9 }), "legs");
});

test("no clear majority is mixed, and so is only core work", () => {
  assert.equal(typeOf({ bench: 3, row: 3, squat: 3 }), "mixed");
  assert.equal(typeOf({ plank: 3 }), "mixed");
});

test("a sport or cardio alone is a sport, beside strength it does not count", () => {
  assert.equal(typeOf({ ski: 1 }), "sport");
  assert.equal(typeOf({ run: 1 }), "sport");
  assert.equal(typeOf({ squat: 4, ski: 1, run: 1 }), "legs");
});

test("the days' colours, the counts and the type held out", () => {
  const types = new Map<string, WorkoutType>([
    ["a", "legs"],
    ["b", "sport"],
    ["c", "legs"],
  ]);
  const days = typesByDay(
    [
      { id: "a", date: "2026-11-02" },
      { id: "b", date: "2026-11-02" },
      { id: "c", date: "2026-11-04" },
    ],
    types,
  );
  assert.deepEqual(days.get("2026-11-02"), ["legs", "sport"]);
  assert.deepEqual(typeCounts(["a", "b", "c"], types), [
    { type: "legs", count: 2 },
    { type: "sport", count: 1 },
  ]);
  assert.equal(dayTypeClass(days.get("2026-11-02"), null), " type-legs");
  assert.equal(dayTypeClass(days.get("2026-11-02"), "sport"), " type-sport");
  assert.equal(dayTypeClass(days.get("2026-11-04"), "sport"), " is-other-type");
  assert.equal(dayTypeClass(undefined, null), "");
});
