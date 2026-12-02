import test from "node:test";
import assert from "node:assert/strict";
import {
  JUDGED_MUSCLES,
  MUSCLES,
  MUSCLE_GROUP,
  VOLUME_GROUPS,
} from "../src/data/muscles.ts";
import { MUSCLES_BY_NAME } from "../src/data/exercise-muscles.ts";
import { catalogueById, catalogue } from "../src/data/catalogue.ts";
import { VIEW_SIDE, ICON_ZONES } from "../src/lib/muscle-figure.ts";
import {
  muscleAnatomy,
  muscleLabel,
  muscleLatin,
} from "../src/lib/catalogue-labels.ts";
import { getLanguage, setCurrentLanguage } from "../src/i18n/index.ts";

test("hipFlexors is the 24th muscle, appended last, in Legs", () => {
  assert.equal(MUSCLES.length, 24);
  assert.equal(MUSCLES.at(-1), "hipFlexors");
  assert.equal(MUSCLE_GROUP.hipFlexors, "Legs");
});

test("every muscle sits in exactly one volume group, in its own category", () => {
  for (const muscle of MUSCLES) {
    const holders = VOLUME_GROUPS.filter(
      (g) => g.main.includes(muscle) || g.minor.includes(muscle),
    );
    assert.equal(holders.length, 1, muscle);
    assert.equal(holders[0].group, MUSCLE_GROUP[muscle], muscle);
  }
  assert.deepEqual(
    VOLUME_GROUPS.map((g) => g.group),
    ["Chest", "Back", "Shoulders", "Arms", "Legs", "Glutes", "Core"],
  );
});

test("twelve main muscles are judged against 10–20", () => {
  assert.deepEqual(
    [...JUDGED_MUSCLES],
    [
      "chest",
      "lats",
      "upperBack",
      "frontDelts",
      "sideDelts",
      "rearDelts",
      "biceps",
      "triceps",
      "quads",
      "hamstrings",
      "calves",
      "glutes",
    ],
  );
  assert.deepEqual(
    VOLUME_GROUPS.flatMap((g) => g.main),
    [...JUDGED_MUSCLES],
  );
  assert.ok(!JUDGED_MUSCLES.includes("tibialis" as never));
  assert.ok(!JUDGED_MUSCLES.includes("hipFlexors" as never));
});

test("leg raises train the hip flexors; sit-ups and climbers a little", () => {
  assert.deepEqual(MUSCLES_BY_NAME["Hanging Leg Raise"], {
    abs: 1,
    obliques: 0.5,
    forearms: 0.5,
    hipFlexors: 1,
  });
  assert.equal(MUSCLES_BY_NAME["Leg Raise"].hipFlexors, 1);
  assert.equal(MUSCLES_BY_NAME["Leg Raise"].abs, 1);
  assert.equal(MUSCLES_BY_NAME["Sit Up"].hipFlexors, 0.5);
  assert.equal(MUSCLES_BY_NAME["V-Up"].hipFlexors, 0.5);
  assert.equal(MUSCLES_BY_NAME["Mountain Climber"].hipFlexors, 0.5);
  assert.equal(MUSCLES_BY_NAME["Dead Bug"].hipFlexors, undefined);
  assert.equal(Object.keys(MUSCLES_BY_NAME).length, catalogue.length);
});

test("the hip flexors show from the front, in the thigh zone", () => {
  assert.equal(VIEW_SIDE.hipFlexors, 1);
  assert.ok((ICON_ZONES.thighs as readonly string[]).includes("hipFlexors"));
});

test("the RDL family is in Legs, with Back among the others", () => {
  for (const id of [
    "Romanian Deadlift",
    "Stiff Leg Deadlift",
    "Dumbbell Romanian Deadlift",
  ]) {
    const exercise = [...catalogueById.values()].find((e) => e.name === id)!;
    assert.equal(exercise.category, "Legs", id);
    assert.ok(exercise.categories?.includes("Back"), id);
  }
});

test("three names per muscle: short, Latin and anatomical", () => {
  const before = getLanguage();
  try {
    setCurrentLanguage("sv");
    assert.equal(muscleAnatomy("soleus"), "Flundremuskeln");
    assert.equal(muscleLabel("lats"), "Breda ryggmuskeln");
    assert.equal(muscleLabel("hipFlexors"), "Höftböjare");
    assert.equal(muscleAnatomy("hipFlexors"), "Höftböjarna (iliopsoas)");
    assert.equal(muscleLatin("abductors"), "gluteus medius");
    setCurrentLanguage("en");
    assert.equal(muscleLabel("hipFlexors"), "Hip flexors");
    assert.equal(muscleAnatomy("hipFlexors"), "Iliopsoas");
    assert.equal(muscleLatin("hipFlexors"), "iliopsoas");
  } finally {
    setCurrentLanguage(before);
  }
});
