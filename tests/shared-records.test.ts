import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type LocalState, type RecordDoc } from "../src/data/model";
import { perLog, shareRecords } from "../src/data/shared-records";
import { completedWorkouts } from "../src/data/selectors";

const record = (id: string, over: Partial<RecordDoc> = {}) =>
  ({
    id,
    kind: "workout",
    revision: 1,
    localVersion: 1,
    deleted: false,
    dirty: false,
    payload: {
      name: id,
      date: "2026-09-13",
      duration: null,
      startedAt: null,
      status: "completed",
      exercises: [],
    },
    ...over,
  }) as RecordDoc;
const log = (...records: RecordDoc[]): LocalState => ({
  ...emptyState(),
  records: Object.fromEntries(records.map((r) => [r.id, r])),
});

test("a reload with nothing new keeps the records but gives a new state", () => {
  const before = shareRecords(emptyState(), log(record("a"), record("b")));
  const after = shareRecords(before, structuredClone(before));
  assert.equal(after.records, before.records);
  assert.notEqual(after, before);
});

test("only the changed record is a new object", () => {
  const before = shareRecords(emptyState(), log(record("a"), record("b")));
  const after = shareRecords(
    before,
    log(record("a"), record("b", { localVersion: 2, dirty: true })),
  );
  assert.notEqual(after.records, before.records);
  assert.equal(after.records.a, before.records.a);
  assert.equal(after.records.b.localVersion, 2);
});

test("every change a sync can make shows", () => {
  const conflict = { change_seq: 9, revision: 3 } as RecordDoc["conflict"];
  for (const change of [
    { revision: 2 },
    { dirty: true },
    { deleted: true },
    { syncError: "Invalid set" },
    { retryOnSync: true },
    { conflict },
  ] satisfies Partial<RecordDoc>[]) {
    const before = shareRecords(emptyState(), log(record("a")));
    const after = shareRecords(before, log(record("a", change)));
    assert.notEqual(after.records.a, before.records.a, JSON.stringify(change));
  }
});

test("a record that is gone or new changes the log", () => {
  const before = shareRecords(emptyState(), log(record("a"), record("b")));
  assert.deepEqual(
    Object.keys(shareRecords(before, log(record("a"))).records),
    ["a"],
  );
  assert.deepEqual(
    Object.keys(shareRecords(before, log(record("a"), record("c"))).records),
    ["a", "c"],
  );
});

test("a result is kept per shown log, and never for one that may change", () => {
  let runs = 0;
  const count = perLog((records) => {
    runs++;
    return Object.keys(records).length;
  });
  const shown = shareRecords(emptyState(), log(record("a"))).records;
  assert.equal(count(shown), 1);
  assert.equal(count(shown), 1);
  assert.equal(runs, 1);
  const writing = log(record("a")).records;
  assert.equal(count(writing), 1);
  writing.b = record("b");
  assert.equal(count(writing), 2);
});

test("a caller that reorders the finished workouts changes only its own list", () => {
  const { records } = shareRecords(emptyState(), log(record("a"), record("b")));
  const first = completedWorkouts(records).map((r) => r.id);
  completedWorkouts(records).reverse();
  assert.deepEqual(
    completedWorkouts(records).map((r) => r.id),
    first,
  );
});
