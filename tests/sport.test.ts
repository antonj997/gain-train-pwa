import test from "node:test";
import assert from "node:assert/strict";
import { catalogue, catalogueById, categories } from "../src/data/catalogue";
import {
  MUSCLES_BY_NAME,
  isCardioExercise,
} from "../src/data/exercise-muscles";
import { SV_NAMES } from "../src/data/exercise-names-sv";
import { MUSCLE_GROUPS } from "../src/data/muscle-sets";
import { initialSet } from "../src/data/workouts";
import { defaultCardioFields } from "../src/lib/cardio";
import { categoryLabel, equipmentLabel } from "../src/lib/catalogue-labels";
import { exerciseDisplayName } from "../src/lib/exercise-name";
import { SPORT_IDS, isSport } from "../src/lib/sport";
import { setCurrentLanguage } from "../src/i18n";

const SPEC_IDS = [
  "builtin:alpine-skiing",
  "builtin:cross-country-skiing",
  "builtin:football",
  "builtin:floorball",
  "builtin:padel",
  "builtin:tennis",
  "builtin:swimming",
  "builtin:climbing",
  "builtin:hiking",
  "builtin:golf",
  "builtin:yoga",
];

test("eleven catalogue sports, category Sport and measure cardio", () => {
  const sports = catalogue.filter((e) => e.category === "Sport");
  assert.deepEqual(sports.map((e) => e.id).sort(), [...SPEC_IDS].sort());
  for (const e of sports) {
    assert.equal(e.measure, "cardio", e.id);
    assert.equal(e.equipment, "sport", e.id);
    assert.ok(isSport(e), e.id);
  }
  assert.deepEqual([...SPORT_IDS].sort(), [...SPEC_IDS].sort());
  assert.ok(categories.includes("Sport"));
  assert.equal(categories.indexOf("Sport"), categories.indexOf("Cardio") + 1);
});

test("every sport has its muscles and a Swedish name", () => {
  setCurrentLanguage("sv");
  const sv: Record<string, string> = {
    "builtin:alpine-skiing": "Alpin skidåkning",
    "builtin:cross-country-skiing": "Längdskidåkning",
    "builtin:football": "Fotboll",
    "builtin:floorball": "Innebandy",
    "builtin:padel": "Padel",
    "builtin:tennis": "Tennis",
    "builtin:swimming": "Simning",
    "builtin:climbing": "Klättring/bouldering",
    "builtin:hiking": "Vandring",
    "builtin:golf": "Golf",
    "builtin:yoga": "Yoga",
  };
  for (const id of SPEC_IDS) {
    const entry = catalogueById.get(id)!;
    assert.ok(MUSCLES_BY_NAME[entry.name], id);
    assert.ok(Object.keys(MUSCLES_BY_NAME[entry.name]).length >= 3, id);
    assert.equal(SV_NAMES[id], sv[id]);
    assert.equal(exerciseDisplayName(id, entry.name, "sv"), sv[id]);
  }
  assert.deepEqual(MUSCLES_BY_NAME["Alpine Skiing"], {
    quads: 1,
    glutes: 1,
    hamstrings: 0.5,
    adductors: 0.5,
    abductors: 0.5,
    abs: 0.5,
    obliques: 0.5,
  });
  assert.equal(categoryLabel("Sport"), "Sport");
  assert.equal(equipmentLabel("sport"), "sport");
  setCurrentLanguage("en");
});

test("a sport's first set is a cardio set, built-in or your own", () => {
  assert.equal(initialSet("builtin:alpine-skiing").measure, "cardio");
  assert.equal(
    initialSet("custom:beach", { category: "Sport", measure: "cardio" })
      .measure,
    "cardio",
  );
  assert.equal(
    initialSet("custom:beach", { category: "Sport" }).measure,
    "cardio",
  );
  assert.ok(isCardioExercise({ category: "Sport" }));
});

test("sport fields: time only unless the sport says more", () => {
  assert.deepEqual(defaultCardioFields("builtin:alpine-skiing"), {
    fields: ["time"],
    distanceUnit: "km",
  });
  assert.deepEqual(defaultCardioFields("builtin:swimming"), {
    fields: ["time", "distance"],
    distanceUnit: "m",
  });
  assert.deepEqual(defaultCardioFields("builtin:cross-country-skiing"), {
    fields: ["time", "distance"],
    distanceUnit: "km",
  });
  // Your own sport with nothing saved: time only.
  assert.deepEqual(defaultCardioFields("custom:x", "Sport").fields, ["time"]);
  // Other cardio keeps its default.
  assert.deepEqual(defaultCardioFields("custom:x").fields, [
    "time",
    "distance",
    "calories",
  ]);
});

test("Sport is no muscle group", () => {
  assert.ok(!(MUSCLE_GROUPS as readonly string[]).includes("Sport"));
  assert.ok(!isSport({ category: "Cardio" }));
  assert.ok(!isSport({}));
});
