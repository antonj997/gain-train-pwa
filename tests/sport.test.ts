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
import { newSportPayload, withSportCategory } from "../src/lib/sport";
import {
  validate,
  type RecordDoc,
  type Workout,
  type WorkoutRecord,
} from "../src/data/model";
import { isHardSet } from "../src/data/muscle-sets";
import { hardSetsPerMuscle } from "../src/data/muscle-map";
import { musclesLookup } from "../src/data/exercise-muscles";
import { historyWeeks } from "../src/lib/history-weeks";
import {
  isSportWorkout,
  sportIdsLookup,
  sportLine,
  sportWorkout,
} from "../src/data/sport";

const SPEC_IDS = [
  "builtin:alpine-skiing",
  "builtin:cross-country-skiing",
  "builtin:football",
  "builtin:floorball",
  "builtin:padel",
  "builtin:tennis",
  "builtin:badminton",
  "builtin:swimming",
  "builtin:climbing",
  "builtin:hiking",
  "builtin:golf",
  "builtin:yoga",
];

test("twelve catalogue sports, category Sport and measure cardio", () => {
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
    "builtin:badminton": "Badminton",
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

// ---- Task 6.3: a sport workout and how it counts

const asRecord = (payload: Workout, id = "w-sport"): WorkoutRecord => ({
  id,
  kind: "workout",
  revision: 1,
  localVersion: 1,
  dirty: false,
  deleted: false,
  payload,
});

test("sportWorkout: a completed workout with one done cardio set", () => {
  const w = sportWorkout({
    exerciseId: "builtin:alpine-skiing",
    name: "Alpin skidåkning",
    date: "2026-11-30",
    values: { durationSec: 5400 },
    now: 1_800_000_000_000,
  });
  assert.equal(w.status, "completed");
  assert.equal(w.startedAt, null);
  assert.equal(w.duration, 90);
  assert.equal(w.completedAt, 1_800_000_000_000);
  assert.equal(w.date, "2026-11-30");
  assert.equal(w.exercises.length, 1);
  const [ex] = w.exercises;
  assert.equal(ex.exerciseId, "builtin:alpine-skiing");
  assert.equal(ex.sets.length, 1);
  assert.equal(ex.sets[0].measure, "cardio");
  assert.equal(ex.sets[0].done, true);
  assert.equal(ex.sets[0].section, "working");
  assert.equal(ex.sets[0].durationSec, 5400);
  assert.doesNotThrow(() => validate("workout", w));
  // The plan mark and the note when given.
  const marked = sportWorkout({
    exerciseId: "builtin:hiking",
    name: "Vandring",
    date: "2026-11-30",
    values: { durationSec: 3600, distanceM: 12000 },
    note: "  Kebnekaise ",
    planMark: {
      planId: "7b0c4f3a-4f0e-4d8e-9a4c-1f1c1c1c1c1c",
      week: 2,
      weeks: 8,
    },
  });
  assert.equal(marked.note, "Kebnekaise");
  assert.equal(marked.plan?.week, 2);
  assert.equal(marked.exercises[0].sets[0].distanceM, 12000);
  assert.doesNotThrow(() => validate("workout", marked));
});

test("sportWorkout needs a time", () => {
  assert.throws(() =>
    sportWorkout({
      exerciseId: "builtin:golf",
      name: "Golf",
      date: "2026-11-30",
      values: { durationSec: 0 },
    }),
  );
});

test("no hard sets: a sport adds nothing to the set counts", () => {
  const w = sportWorkout({
    exerciseId: "builtin:alpine-skiing",
    name: "Alpin skidåkning",
    date: "2026-11-30",
    values: { durationSec: 5400 },
  });
  assert.equal(w.exercises[0].sets.filter(isHardSet).length, 0);
  const musclesOf = musclesLookup({});
  assert.equal(hardSetsPerMuscle([w], musclesOf).size, 0);
});

test("isSportWorkout: every exercise a sport", () => {
  const isSportId = sportIdsLookup({});
  const ski = sportWorkout({
    exerciseId: "builtin:alpine-skiing",
    name: "Alpin skidåkning",
    date: "2026-11-30",
    values: { durationSec: 5400 },
  });
  assert.ok(isSportWorkout(ski, isSportId));
  assert.ok(!isSportWorkout({ exercises: [] }, isSportId));
  const mixed = {
    exercises: [
      ...ski.exercises,
      { ...ski.exercises[0], exerciseId: "builtin:squat" },
    ],
  };
  assert.ok(!isSportWorkout(mixed, isSportId));
  // Your own sport counts too.
  const own = {
    beach: {
      id: "beach",
      kind: "exercise",
      revision: 1,
      localVersion: 1,
      dirty: false,
      deleted: false,
      payload: {
        name: "Beachvolley",
        category: "Sport",
        note: "",
        favourite: false,
        measure: "cardio",
      },
    },
  } as unknown as Record<string, RecordDoc>;
  assert.ok(sportIdsLookup(own)("beach"));
  assert.ok(!sportIdsLookup(own)("nope"));
});

test("historyWeeks counts the sport workout but none of its sets", () => {
  const ski = asRecord(
    sportWorkout({
      exerciseId: "builtin:alpine-skiing",
      name: "Alpin skidåkning",
      date: "2026-11-30",
      values: { durationSec: 5400 },
    }),
  );
  const [week] = historyWeeks([ski], "2026-12-02", null, "");
  assert.equal(week.summary.workouts, 1);
  assert.equal(week.summary.sets, 0);
});

test("sportLine: the time and the distance", () => {
  setCurrentLanguage("sv");
  const hike = sportWorkout({
    exerciseId: "builtin:hiking",
    name: "Vandring",
    date: "2026-11-30",
    values: { durationSec: 5400, distanceM: 12000 },
  });
  assert.equal(sportLine(hike), "1 h 30 min · 12 km");
  const ski = sportWorkout({
    exerciseId: "builtin:alpine-skiing",
    name: "Alpin skidåkning",
    date: "2026-11-30",
    values: { durationSec: 2700 },
  });
  assert.equal(sportLine(ski), "45 min");
  const swim = sportWorkout({
    exerciseId: "builtin:swimming",
    name: "Simning",
    date: "2026-11-30",
    values: { durationSec: 1800, distanceM: 1500 },
  });
  assert.equal(
    sportLine(swim, () => "m"),
    "30 min · 1500 m",
  );
  setCurrentLanguage("en");
});

// ---- Task 6.7: your own sport

test("newSportPayload: a Sport that logs cardio, its groups as categories", () => {
  const { payload, cardioFields } = newSportPayload({
    name: " Beachvolley ",
    fields: ["distance", "heartRate"],
    muscles: { quads: 1, calves: 0.5, frontDelts: 0.5 },
    icon: "heart",
  });
  assert.equal(payload.category, "Sport");
  assert.equal(payload.measure, "cardio");
  assert.equal(payload.name, "Beachvolley");
  assert.equal(payload.icon, "heart");
  assert.deepEqual(payload.categories, ["Legs", "Shoulders"]);
  assert.deepEqual(payload.muscles, { quads: 1, calves: 0.5, frontDelts: 0.5 });
  assert.doesNotThrow(() => validate("exercise", payload));
  assert.deepEqual(cardioFields.fields, ["time", "distance", "heartRate"]);
  // Time is always a field; level and incline never are.
  assert.deepEqual(
    newSportPayload({
      name: "Dans",
      fields: ["level", "incline"],
      muscles: {},
      icon: "sport",
    }).cardioFields.fields,
    ["time"],
  );
  const bare = newSportPayload({
    name: "Dans",
    fields: [],
    muscles: {},
    icon: "sport",
  }).payload;
  assert.equal(bare.category, "Sport");
  assert.equal(bare.categories, undefined);
  assert.doesNotThrow(() => validate("exercise", bare));
});

test("withSportCategory keeps a sport a sport as its muscles change", () => {
  const next = withSportCategory({
    name: "Beachvolley",
    category: "Sport",
    note: "",
    favourite: false,
    measure: "cardio",
    muscles: { lats: 1, biceps: 0.5 },
  });
  assert.equal(next.category, "Sport");
  assert.deepEqual(next.categories, ["Back", "Arms"]);
});
