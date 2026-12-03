import test from "node:test";
import assert from "node:assert/strict";
import {
  editableSport,
  editedSportWorkout,
  isBuiltinSport,
  sportWorkout,
} from "../src/data/sport";
import { summarize } from "../src/data/summary";
import { weekTotals } from "../src/lib/week-summary";

const ski = () =>
  sportWorkout({
    exerciseId: "builtin:alpine-skiing",
    name: "Alpin skidåkning",
    date: "2026-11-27",
    values: { durationSec: 18000, distanceM: 4000 },
    note: "Puder",
    planMark: {
      planId: "7b0c4f3a-4f0e-4d8e-9a4c-1f1c1c1c1c1c",
      week: 2,
      weeks: 8,
    },
    now: 1,
  });

test("editableSport: a finished one-sport workout gives its values", () => {
  const found = editableSport(ski(), isBuiltinSport);
  assert.equal(found?.exerciseId, "builtin:alpine-skiing");
  assert.deepEqual(found?.values, { durationSec: 18000, distanceM: 4000 });
});

test("editableSport: a strength workout, or a second exercise, is not a sport", () => {
  const w = ski();
  assert.equal(
    editableSport(
      {
        ...w,
        exercises: [{ ...w.exercises[0], exerciseId: "builtin:bench-press" }],
      },
      isBuiltinSport,
    ),
    null,
  );
  assert.equal(
    editableSport(
      { ...w, exercises: [w.exercises[0], w.exercises[0]] },
      isBuiltinSport,
    ),
    null,
  );
  assert.equal(
    editableSport({ ...w, status: "started" } as never, isBuiltinSport),
    null,
  );
});

test("editedSportWorkout: new time, date and note; the set id and plan mark stay", () => {
  const w = ski();
  const edited = editedSportWorkout(w, {
    date: "2026-11-26",
    values: { durationSec: 7200 },
    note: "",
  });
  assert.equal(edited.date, "2026-11-26");
  assert.equal(edited.duration, 120);
  assert.equal(edited.note, undefined);
  assert.equal(edited.plan?.week, 2);
  assert.equal(edited.createdAt, w.createdAt);
  const [set] = edited.exercises[0].sets;
  assert.equal(set.id, w.exercises[0].sets[0].id);
  assert.equal(set.durationSec, 7200);
  assert.equal(set.distanceM, undefined);
  assert.throws(() =>
    editedSportWorkout(w, { date: "2026-11-26", values: {}, note: "" }),
  );
});

test("a sport's time is not workout time: summarize and weekTotals leave it out", () => {
  const strength = {
    ...ski(),
    exercises: [{ ...ski().exercises[0], exerciseId: "builtin:bench-press" }],
    duration: 60,
  };
  const s = summarize([ski(), strength], 7, "2026-11-28");
  assert.equal(s.duration, 60);
  assert.equal(s.minutes, 60);
  assert.equal(s.workouts, 2);
  const week = weekTotals([ski(), strength], "2026-11-28");
  assert.equal(week.minutes, 60);
  assert.equal(week.workouts, 2);
});
