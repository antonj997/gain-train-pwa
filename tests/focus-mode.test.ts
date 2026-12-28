import assert from "node:assert/strict";
import test from "node:test";
import type { Exercise } from "../src/data/model.ts";
import {
  focusOffset,
  focusSpot,
  headOf,
  openingSet,
  readWorkoutView,
  saveWorkoutView,
  spotAfterCheck,
  stepsInFocus,
  swipeStep,
} from "../src/lib/focus-mode.ts";

test("a workout opens in the list; focus is kept only for the workout it was chosen in", () => {
  const items = new Map<string, string>();
  const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    },
  });
  try {
    assert.equal(readWorkoutView("w1"), "list");
    // What the version before stored for every workout.
    items.set("gt-workout-view", "focus");
    assert.equal(readWorkoutView("w1"), "list");
    saveWorkoutView("w1", "focus");
    assert.equal(readWorkoutView("w1"), "focus");
    assert.equal(readWorkoutView("w2"), "list");
    saveWorkoutView("w1", "list");
    assert.equal(readWorkoutView("w1"), "list");
  } finally {
    if (before) Object.defineProperty(globalThis, "localStorage", before);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

/** "a" with sets like "1 0 0d": checked, open, an open drop. */
const exercise = (id: string, sets: string, measure = "reps") =>
  ({
    id,
    exerciseId: id,
    name: id,
    sets: sets
      .split(" ")
      .filter(Boolean)
      .map((s, i) => ({
        id: `${id}${i + 1}`,
        done: s[0] === "1",
        ...(s.endsWith("d") ? { drop: true } : {}),
        section: "working",
        measure,
      })),
  }) as unknown as Exercise;

test("it opens on the workout's next set, and stays on a set that is there", () => {
  const all = [exercise("a", "1 1"), exercise("b", "1 0 0")];
  assert.deepEqual(focusSpot(all, null), { exerciseId: "b", setId: "b2" });
  assert.deepEqual(focusSpot(all, { exerciseId: "a", setId: "a1" }), {
    exerciseId: "a",
    setId: "a1",
  });
  // The set was deleted, then the exercise.
  assert.deepEqual(focusSpot(all, { exerciseId: "b", setId: "gone" }), {
    exerciseId: "b",
    setId: "b2",
  });
  assert.deepEqual(focusSpot(all, { exerciseId: "x", setId: "x1" }), {
    exerciseId: "b",
    setId: "b2",
  });
  assert.equal(focusSpot([], null), null);
  assert.equal(openingSet(exercise("a", "1 1 1d")), "a2");
});

test("a checked set moves on: below, then skipped above, then the next exercise", () => {
  const at = (id: string, set: number) => ({
    exerciseId: id,
    setId: `${id}${set}`,
  });
  assert.deepEqual(
    spotAfterCheck([exercise("a", "1 1 1d 0")], at("a", 2)),
    at("a", 4),
  );
  assert.deepEqual(
    spotAfterCheck([exercise("a", "0 1")], at("a", 2)),
    at("a", 1),
  );
  const rest = [exercise("a", "0"), exercise("b", "1"), exercise("c", "1 0")];
  assert.deepEqual(spotAfterCheck(rest, at("b", 1)), at("c", 2));
  // Past the end it starts over.
  assert.deepEqual(
    spotAfterCheck([exercise("a", "0"), exercise("b", "1")], at("b", 1)),
    at("a", 1),
  );
  assert.deepEqual(
    spotAfterCheck([exercise("a", "1")], at("a", 1)),
    at("a", 1),
  );
});

test("a drop is checked with the set above it", () => {
  const { sets } = exercise("a", "1 0 0d 0d");
  assert.deepEqual(headOf(sets, "a4"), { index: 1 });
  assert.deepEqual(headOf(sets, "a1"), { index: 0 });
  assert.equal(headOf(sets, null), null);
});

test("time, cardio and holds keep the list's card", () => {
  assert.equal(stepsInFocus(exercise("a", "0 0"), false), true);
  assert.equal(stepsInFocus(exercise("a", "0"), true), false);
  assert.equal(stepsInFocus(exercise("a", "0", "seconds"), false), false);
  assert.equal(stepsInFocus(exercise("a", "0", "cardio"), false), false);
});

test("a swipe goes on past 80 px or with a flick, and has a band at the ends", () => {
  assert.equal(swipeStep(-90, 0), 1);
  assert.equal(swipeStep(90, 0), -1);
  assert.equal(swipeStep(-60, 0), 0);
  assert.equal(swipeStep(-40, -0.6), 1);
  // A flick back is a change of mind.
  assert.equal(swipeStep(-40, 0.6), 0);
  const middle = { first: false, last: false, width: 390 };
  assert.equal(focusOffset(-100, middle), -100);
  assert.ok(focusOffset(100, { ...middle, first: true }) < 60);
  assert.ok(focusOffset(-100, { ...middle, last: true }) > -60);
});
