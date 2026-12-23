import test from "node:test";
import assert from "node:assert/strict";
import type { Workout } from "../src/data/model";
import { workoutWeekText } from "../src/lib/week-summary";
import { setCurrentLanguage } from "../src/i18n";

const done = (date: string): { id: string; payload: Workout } => ({
  id: crypto.randomUUID(),
  payload: {
    name: "Benpass",
    date,
    duration: null,
    startedAt: null,
    status: "completed",
    exercises: [],
  },
});

test("the receipt's week: against the goal, else its place in the week", () => {
  setCurrentLanguage("sv");
  // Monday 16 November to Sunday the 22nd; the 13th is the week before.
  const others = [done("2026-11-17"), done("2026-11-13")];
  const now = done("2026-11-19");
  assert.equal(
    workoutWeekText({}, now, others, 3),
    "2 av 3 pass den här veckan",
  );
  assert.equal(
    workoutWeekText({}, now, others, null),
    "2:a passet den här veckan",
  );
  setCurrentLanguage("en");
});
