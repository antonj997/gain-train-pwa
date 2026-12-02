import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Plan, Routine, WorkoutSet } from "../src/data/model.ts";
import { musclesLookup } from "../src/data/exercise-muscles.ts";
import { muscleVolume, plannedWeekVolume } from "../src/data/muscle-volume.ts";
import { coachSuggestions } from "../src/data/coach.ts";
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
// The mockup's Styrkeblock: Tryckpass Monday and Saturday, Benpass Thursday;
// today is Thursday 19 November, week 4, with Monday's Tryckpass done.
const plan = {
  schemaVersion: 2,
  name: "Styrkeblock",
  startDate: "2026-10-26",
  endDate: "2026-12-20",
  cycleWeeks: 1,
  template: [["r-push", null, null, "r-legs", null, "r-push", null]],
  overrides: {},
  goalIds: [],
} as Plan;
const TODAY = "2026-11-19";
const doneWeek = {
  chest: 5.5,
  upperChest: 5,
  frontDelts: 9,
  sideDelts: 4.5,
  triceps: 8,
  traps: 3,
};
const inSwedish = (check: () => void) => {
  const before = getLanguage();
  setCurrentLanguage("sv");
  try {
    check();
  } finally {
    setCurrentLanguage(before);
  }
};

const suggestionsFor = (list = routines) =>
  coachSuggestions({
    rows: muscleVolume(doneWeek, plannedWeekVolume(plan, list, 4, musclesOf))
      .rows,
    plan,
    today: TODAY,
    routines: list,
    doneToday: false,
    musclesOf,
  });

test("the coach box: today's missing muscle first, then the missing pull", () =>
  inSwedish(() => {
    const list = suggestionsFor();
    assert.deepEqual(
      list.map((s) => s.text),
      ["Baksida lår 0 av 10, i dag Benpass", "Rygg och biceps 0 i veckan"],
    );
    assert.deepEqual(
      list.map((s) => s.action),
      [
        "Lägg till rumänsk marklyft och lårcurl i dag",
        "Lägg till rodd på lördag",
      ],
    );
    assert.deepEqual(
      list.map((s) => s.done),
      ["Tillagt i dagens Benpass", "Tillagt i lördagens Tryckpass"],
    );
  }));

test("applying adds the sets to the routines, and the plan shows them", () =>
  inSwedish(() => {
    const [hams, row] = suggestionsFor();
    const changed = hams.apply();
    assert.equal(changed.length, 1);
    assert.equal(changed[0].id, "r-legs");
    const after = new Map(routines);
    after.set("r-legs", changed[0].routine);
    assert.equal(plannedWeekVolume(plan, after, 4, musclesOf).hamstrings, 6);
    const rowed = row.apply();
    assert.equal(rowed[0].id, "r-push");
    after.set("r-push", rowed[0].routine);
    // Tryckpass is planned twice a week, so the row counts twice.
    assert.equal(plannedWeekVolume(plan, after, 4, musclesOf).lats, 6);
    // Once applied, neither suggestion is offered again.
    assert.deepEqual(suggestionsFor(after), []);
  }));

test("no suggestion for today once today's workout is done, and at most two", () =>
  inSwedish(() => {
    const list = coachSuggestions({
      rows: muscleVolume(
        doneWeek,
        plannedWeekVolume(plan, routines, 4, musclesOf),
      ).rows,
      plan,
      today: TODAY,
      routines,
      doneToday: true,
      musclesOf,
    });
    assert.deepEqual(
      list.map((s) => s.text),
      ["Rygg och biceps 0 i veckan"],
    );
  }));
