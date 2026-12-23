import assert from "node:assert/strict";
import test from "node:test";
import { setCurrentLanguage } from "../src/i18n/index.ts";
import { JUDGED_MUSCLES } from "../src/data/muscles.ts";
import {
  groupMuscle,
  muscleStanding,
  nextMuscle,
  weakestMuscle,
  weekConclusion,
} from "../src/lib/muscle-week.ts";

const every = (sets: number) =>
  Object.fromEntries(JUDGED_MUSCLES.map((m) => [m, sets]));

test("the week's line says what is so far", () => {
  setCurrentLanguage("sv");
  try {
    assert.equal(weekConclusion({}), "Inga set den här veckan än");
    assert.equal(
      weekConclusion({ chest: 6, triceps: 3 }),
      "10 av 12 muskler har inga set än",
    );
    assert.match(
      weekConclusion({ ...every(12), lats: 3.5 }),
      /^Minst hittills: .+, 3,5 av 10 set$/,
    );
    assert.equal(
      weekConclusion(every(10)),
      "Alla 12 huvudmuskler har fått minst 10 set",
    );
  } finally {
    setCurrentLanguage("en");
  }
});

test("a muscle stands under, inside or over 10–20, a minor one is not judged", () => {
  setCurrentLanguage("sv");
  try {
    assert.equal(muscleStanding("lats", 3), "7 set kvar till riktmärket 10–20");
    assert.equal(muscleStanding("lats", 10), "Inom riktmärket 10–20");
    assert.equal(muscleStanding("lats", 20.5), "Över riktmärket 10–20");
    assert.match(muscleStanding("traps", 3), /bedöms inte/);
  } finally {
    setCurrentLanguage("en");
  }
});

test("the weakest muscle, a group's muscle and the next one of a shape", () => {
  assert.equal(weakestMuscle({ ...every(12), glutes: 2 }), "glutes");
  assert.equal(groupMuscle("Back", { lats: 5, upperBack: 4 }), "upperBack");
  assert.equal(groupMuscle("Core", { abs: 5 }), "obliques");
  assert.equal(nextMuscle(["biceps", "brachialis"], "lats"), "biceps");
  assert.equal(nextMuscle(["biceps", "brachialis"], "biceps"), "brachialis");
  assert.equal(nextMuscle(["biceps", "brachialis"], "brachialis"), "biceps");
});
