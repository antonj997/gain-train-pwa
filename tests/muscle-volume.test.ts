import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Plan, Routine, WorkoutSet } from "../src/data/model.ts";
import { muscleVolume, plannedWeekVolume } from "../src/data/muscle-volume.ts";
import { musclesLookup } from "../src/data/exercise-muscles.ts";

const musclesOf = musclesLookup([]);

const set = (section: WorkoutSet["section"] = "working", drop = false) =>
  ({
    id: randomUUID(),
    reps: 8,
    weight: 50,
    load: "weight",
    section,
    done: false,
    ...(drop ? { drop: true } : {}),
  }) as WorkoutSet;

function routine(name: string, items: [string, number][]): Routine {
  return {
    schemaVersion: 2,
    name,
    exercises: items.map(([id, n]) => ({
      id: randomUUID(),
      exerciseId: id,
      name: id,
      sets: [set("warmup"), ...Array.from({ length: n }, () => set())],
    })),
  } as Routine;
}

// The mockup's Styrkeblock: Tryckpass Monday and Saturday, Benpass Thursday.
const TRYCK = routine("Tryckpass", [
  ["builtin:bench-press", 4],
  ["builtin:incline-dumbbell-press", 3],
  ["builtin:overhead-press", 3],
  ["builtin:lateral-raise", 3],
  ["builtin:triceps-pushdown", 3],
]);
const BEN = routine("Benpass", [
  ["builtin:squat", 3],
  ["builtin:bulgarian-split-squat", 3],
  ["builtin:standing-calf-raise", 3],
]);

test("Axlar sums the main muscles; inside counts those at 10–20", () => {
  const { rows } = muscleVolume(
    { frontDelts: 8, sideDelts: 4.5 },
    { frontDelts: 16 },
  );
  const shoulders = rows.find((r) => r.group === "Shoulders")!;
  assert.equal(shoulders.judged, true);
  assert.equal(shoulders.sum, 12.5);
  assert.equal(shoulders.planSum, 16);
  assert.equal(shoulders.inside, 0);
  assert.equal(shoulders.mains, 3);
  assert.equal(shoulders.allInside, false);
  assert.deepEqual(
    shoulders.muscles.map((m) => [m.muscle, m.done, m.plan, m.minor]),
    [
      ["frontDelts", 8, 16, false],
      ["sideDelts", 4.5, 0, false],
      ["rearDelts", 0, 0, false],
    ],
  );
  const chest = muscleVolume({ chest: 12, upperChest: 3 }, {}).rows.find(
    (r) => r.group === "Chest",
  )!;
  assert.equal(chest.sum, 12);
  assert.equal(chest.inside, 1);
  assert.equal(chest.allInside, true);
  // Main muscles first, then the minor ones.
  assert.deepEqual(
    chest.muscles.map((m) => [m.muscle, m.minor]),
    [
      ["chest", false],
      ["upperChest", true],
    ],
  );
});

test("order by plan per muscle, then done; Core last", () => {
  const { rows, collapsed } = muscleVolume(
    { chest: 6, lats: 2, frontDelts: 8, quads: 6, glutes: 6, abs: 3 },
    {
      chest: 11,
      frontDelts: 16,
      sideDelts: 12,
      triceps: 16,
      quads: 6,
      glutes: 6,
      lats: 0,
      calves: 3,
    },
  );
  // Planned sets per main muscle: Back 0, Legs 3, Glutes 6, Arms 8,
  // Shoulders 9.33, Chest 11.
  assert.deepEqual(
    rows.map((r) => r.group),
    ["Back", "Legs", "Glutes", "Arms", "Shoulders", "Chest", "Core"],
  );
  assert.deepEqual(collapsed, []);
  const core = rows.at(-1)!;
  assert.equal(core.judged, false);
  assert.equal(core.mains, 0);
  assert.deepEqual(
    core.muscles.map((m) => [m.muscle, m.done, m.minor]),
    [
      ["abs", 3, true],
      ["obliques", 0, true],
    ],
  );
});

test("only a group with 0 done and 0 planned on every main collapses", () => {
  const { rows, collapsed } = muscleVolume(
    // Arms: only the minor forearms are trained; that does not count.
    { chest: 4, forearms: 3 },
    { chest: 8, quads: 4 },
  );
  assert.deepEqual(collapsed, ["Back", "Shoulders", "Arms", "Glutes"]);
  // The collapsed groups follow the others, before Core.
  assert.deepEqual(
    rows.map((r) => r.group),
    ["Legs", "Chest", "Back", "Shoulders", "Arms", "Glutes", "Core"],
  );
  // Core never collapses: it is not judged.
  assert.ok(!collapsed.includes("Core"));
});

test("the planned week counts working sets × level from the routines", () => {
  const routines = new Map([
    ["r-push", TRYCK],
    ["r-legs", BEN],
  ]);
  const plan: Plan = {
    schemaVersion: 2,
    name: "Styrkeblock",
    startDate: "2026-10-26",
    endDate: "2026-12-20",
    cycleWeeks: 1,
    // Push Monday, a group Wednesday, legs Thursday, a day type Friday, push Saturday.
    template: [
      ["r-push", null, "group:g1", "r-legs", "type:pull", "r-push", "rest"],
    ],
    overrides: {},
    goalIds: [],
  } as Plan;
  const sets = plannedWeekVolume(plan, routines, 4, musclesOf);
  // Bench 4 + incline 3 × 0.5 per Tryckpass, two of them; warm-ups count nothing.
  assert.equal(sets.chest, 2 * (4 + 1.5));
  assert.equal(sets.quads, 6);
  assert.equal(sets.glutes, 6);
  assert.equal(sets.calves, 3);
  assert.equal(sets.lats, undefined);
  assert.equal(sets.hamstrings, undefined);
  // An override on that week's Friday adds a third push day.
  const withOverride = {
    ...plan,
    overrides: { "2026-11-20": "r-push" },
  } as Plan;
  assert.equal(
    plannedWeekVolume(withOverride, routines, 4, musclesOf).chest,
    3 * 5.5,
  );
  // Outside the period nothing is planned.
  assert.deepEqual(plannedWeekVolume(plan, routines, 20, musclesOf), {});
});
