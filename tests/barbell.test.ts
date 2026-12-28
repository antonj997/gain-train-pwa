import test from "node:test";
import assert from "node:assert/strict";
import { barLoad, togglePlate } from "../src/lib/barbell";
import { PLATES } from "../src/lib/warmup";

const all = { bar: 20, plates: [...PLATES] };

test("barLoad: the plates per side, heaviest first", () => {
  assert.deepEqual(barLoad(100, all), { kind: "plates", plates: [25, 15] });
  assert.deepEqual(barLoad(142.5, all), {
    kind: "plates",
    plates: [25, 25, 10, 1.25],
  });
  assert.deepEqual(barLoad(20, all), { kind: "plates", plates: [] });
});

test("barLoad: a gym without 25s gets other plates for the same weight", () => {
  const plates = PLATES.filter((p) => p !== 25);
  assert.deepEqual(barLoad(100, { bar: 20, plates }), {
    kind: "plates",
    plates: [20, 20],
  });
});

test("barLoad: no weight, and one lighter than the bar", () => {
  assert.equal(barLoad(null, all), null);
  assert.equal(barLoad(0, all), null);
  assert.deepEqual(barLoad(15, all), { kind: "light" });
  assert.deepEqual(barLoad(15, { ...all, bar: 15 }), {
    kind: "plates",
    plates: [],
  });
});

test("barLoad: the nearest weight the plates can make, the lighter on a tie", () => {
  assert.deepEqual(barLoad(101, all), {
    kind: "uneven",
    nearest: 100,
    plates: [25, 15],
  });
  assert.deepEqual(barLoad(102, all), {
    kind: "uneven",
    nearest: 102.5,
    plates: [25, 15, 1.25],
  });
  assert.deepEqual(barLoad(65, { bar: 20, plates: [20, 10] }), {
    kind: "uneven",
    nearest: 60,
    plates: [20],
  });
});

test("togglePlate: adds and takes away, heaviest first, and one always stays", () => {
  assert.deepEqual(togglePlate([25, 20, 10], 25), [20, 10]);
  assert.deepEqual(togglePlate([20, 10], 25), [25, 20, 10]);
  assert.deepEqual(togglePlate([20], 20), [20]);
});
