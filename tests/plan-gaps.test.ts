import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Plan, Routine, WorkoutSet } from "../src/data/model.ts";
import { musclesLookup } from "../src/data/exercise-muscles.ts";
import { plannedWeekVolume } from "../src/data/muscle-volume.ts";
import { gapActions, gapMuscleText, planGaps } from "../src/data/plan-gaps.ts";
import { getLanguage, setCurrentLanguage } from "../src/i18n/index.ts";

const musclesOf = musclesLookup([]);
const set = () =>
  ({
    id: randomUUID(),
    reps: 8,
    weight: 50,
    load: "weight",
    section: "working",
    done: false,
  }) as WorkoutSet;
const routine = (name: string, items: [string, number][]): Routine =>
  ({
    schemaVersion: 2,
    name,
    exercises: items.map(([id, n]) => ({
      id: randomUUID(),
      exerciseId: id,
      name: id,
      sets: Array.from({ length: n }, set),
    })),
  }) as Routine;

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
const routines = new Map([
  ["r-push", TRYCK],
  ["r-legs", BEN],
]);
const plan = {
  schemaVersion: 2,
  name: "Vinterblock",
  startDate: "2026-12-21",
  endDate: "2027-02-14",
  cycleWeeks: 1,
  template: [["r-push", null, null, "r-legs", null, "r-push", null]],
  overrides: {},
  goalIds: [],
} as Plan;
const inSwedish = (check: () => void) => {
  const before = getLanguage();
  setCurrentLanguage("sv");
  try {
    check();
  } finally {
    setCurrentLanguage(before);
  }
};

test("push and legs without pulling or a hinge: both gaps, and the muscles at 0", () => {
  const planned = plannedWeekVolume(plan, routines, 1, musclesOf);
  const gaps = planGaps(planned)!;
  assert.equal(gaps.pull, true);
  assert.equal(gaps.hinge, true);
  assert.deepEqual(gaps.zero, ["lats", "biceps", "hamstrings"]);
  assert.equal(gaps.gluteNoHams, true);
  inSwedish(() =>
    assert.equal(
      gapMuscleText(gaps.zero),
      "Breda ryggmuskeln, biceps och baksida lår",
    ),
  );
});

test("a balanced week has no gaps", () => {
  assert.equal(
    planGaps({
      chest: 10,
      lats: 10,
      upperBack: 10,
      frontDelts: 10,
      sideDelts: 10,
      rearDelts: 10,
      biceps: 10,
      triceps: 10,
      quads: 10,
      hamstrings: 10,
      calves: 10,
      glutes: 10,
    }),
    null,
  );
});

test("the hinge action adds Romanian Deadlift, 3 × 8–10, to the first lower-body day", () =>
  inSwedish(() => {
    const planned = plannedWeekVolume(plan, routines, 1, musclesOf);
    const actions = gapActions(plan, routines, planGaps(planned)!);
    assert.deepEqual(
      actions.map((a) => a.id),
      ["hinge", "pull"],
    );
    const hinge = actions[0];
    assert.equal(hinge.label, "Lägg till rumänsk marklyft i Benpass");
    const result = hinge.apply();
    assert.equal(result.plan, plan);
    assert.equal(result.routines.length, 1);
    assert.equal(result.routines[0].id, "r-legs");
    const added = result.routines[0].routine.exercises.at(-1)!;
    assert.equal(added.exerciseId, "builtin:romanian-deadlift");
    assert.equal(added.sets.length, 3);
    assert.ok(added.sets.every((s) => s.section === "working" && !s.done));
    assert.deepEqual(added.repRange, { min: 8, max: 10 });
    // The routines given are left as they were.
    assert.equal(BEN.exercises.length, 3);
    const after = plannedWeekVolume(
      plan,
      new Map([...routines, ["r-legs", result.routines[0].routine]]),
      1,
      musclesOf,
    );
    assert.equal(after.hamstrings, 3);
  }));

test("the pull action fills the first free weekday with a pull day", () =>
  inSwedish(() => {
    const planned = plannedWeekVolume(plan, routines, 1, musclesOf);
    const pull = gapActions(plan, routines, planGaps(planned)!).find(
      (a) => a.id === "pull",
    )!;
    assert.equal(pull.label, "Lägg till ett dragpass på tisdag");
    const result = pull.apply();
    assert.equal(result.plan.template[0][1], "type:pull");
    assert.deepEqual(result.routines, []);
    // With no free day, a seated row goes into the first routine.
    const full = {
      ...plan,
      template: [
        ["r-push", "r-legs", "r-legs", "r-push", "r-legs", "r-push", "r-legs"],
      ],
    } as Plan;
    const row = gapActions(full, routines, planGaps(planned)!).find(
      (a) => a.id === "pull",
    )!;
    assert.equal(row.label, "Lägg till sittande rodd i Tryckpass");
    const rowed = row.apply();
    assert.equal(
      rowed.routines[0].routine.exercises.at(-1)!.exerciseId,
      "builtin:seated-cable-row",
    );
  }));
