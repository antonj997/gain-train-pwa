import test from "node:test";
import assert from "node:assert/strict";
import {
  bestInWindow,
  currentValue,
  isEasySet,
} from "../src/data/current-strength";

const items = [
  { date: "2026-11-01", value: 117 },
  { date: "2026-11-08", value: 105 },
  { date: "2026-11-15", value: 105 },
  { date: "2026-11-22", value: null },
];

test("the current value is the best of the last 30 days, today included", () => {
  // Calm sessions after the heavy one do not pull it down…
  assert.deepEqual(bestInWindow(items, "2026-11-22"), {
    date: "2026-11-01",
    value: 117,
  });
  assert.equal(bestInWindow(items, "2026-11-30")?.value, 117);
  // …until the heavy one is older than 30 days.
  assert.deepEqual(bestInWindow(items, "2026-12-01"), {
    date: "2026-11-15",
    value: 105,
  });
  // Nothing before the first session.
  assert.equal(bestInWindow(items, "2026-10-31"), null);
});

test("with nothing in 30 days the last value stays, marked stale", () => {
  assert.deepEqual(currentValue(items, "2026-11-20"), {
    date: "2026-11-01",
    value: 117,
    stale: false,
  });
  assert.deepEqual(currentValue(items, "2027-02-01"), {
    date: "2026-11-01",
    value: 117,
    stale: true,
  });
  assert.equal(currentValue([], "2026-11-20"), null);
  assert.equal(
    currentValue([{ date: "2026-11-01", value: null }], "2026-11-20"),
    null,
  );
});

test("a set is easy from RIR 4; without RIR it is not", () => {
  assert.equal(isEasySet({}), false);
  assert.equal(isEasySet({ rir: 2 }), false);
  // A legacy "3+" reads 3: it counts.
  assert.equal(isEasySet({ rir: 3 }), false);
  assert.equal(isEasySet({ rir: 3, rirHigh: 4 }), true);
  assert.equal(isEasySet({ rir: 3, rirHigh: 5 }), true);
});
