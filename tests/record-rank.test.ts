import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyState,
  newSet,
  type RecordDoc,
  type WorkoutSet,
} from "../src/data/model";
import { shareRecords } from "../src/data/shared-records";
import {
  liveRankedRecords,
  quietRecord,
  rankedKindsLabel,
  rankedRecords,
  recordBadgeText,
  recordBadges,
  recordKindShort,
  recordSetKinds,
  workoutRecords,
} from "../src/data/record-rank";
import { setCurrentLanguage } from "../src/i18n";

const ID = "builtin:bench-press";
const set = (overrides: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: crypto.randomUUID(),
  reps: 5,
  weight: 100,
  load: "weight",
  section: "working",
  done: true,
  ...overrides,
});
let order = 0;
const workout = (
  date: string,
  sets: WorkoutSet[],
  more: { exerciseId: string; sets: WorkoutSet[] }[] = [],
): RecordDoc => ({
  id: `w${++order}`,
  kind: "workout",
  revision: 1,
  localVersion: 1,
  dirty: false,
  deleted: false,
  payload: {
    name: "Push",
    date,
    duration: null,
    startedAt: null,
    status: "completed",
    exercises: [
      { id: crypto.randomUUID(), exerciseId: ID, name: "Bench", sets },
      ...more.map((ex) => ({
        id: crypto.randomUUID(),
        exerciseId: ex.exerciseId,
        name: ex.exerciseId,
        sets: ex.sets,
      })),
    ],
  },
});

test("a first session holds no record", () => {
  assert.deepEqual(rankedRecords([workout("2026-11-01", [set()])]), []);
});

test("more weight is the heaviest record, ranked above the others it also beat", () => {
  const first = workout("2026-11-01", [set({ weight: 100, reps: 5 })]);
  const second = workout("2026-11-04", [
    set({ weight: 100, reps: 6 }),
    set({ weight: 102.5, reps: 5 }),
  ]);
  const [event] = rankedRecords([first, second]);
  assert.equal(event.workoutId, second.id);
  assert.deepEqual(event.kinds, ["heaviest", "reps", "e1rm"]);
  assert.equal(event.top, "heaviest");
  assert.equal(event.set.weight, 102.5);
});

test("a tie on weight is no heaviest record; more reps at that weight is a rep record", () => {
  const records = [
    workout("2026-11-01", [set({ weight: 100, reps: 5 })]),
    workout("2026-11-04", [set({ weight: 100, reps: 7 })]),
  ];
  const [event] = rankedRecords(records);
  assert.deepEqual(event.kinds, ["reps", "e1rm"]);
  assert.equal(event.top, "reps");
});

test("a rep record needs the same load before; a new weight with a better estimate is quieter", () => {
  const records = [
    workout("2026-11-01", [
      set({ weight: 80, reps: 5 }),
      set({ weight: 85, reps: 3 }),
    ]),
    // 82.5 × 5 has not been done before: e1RM only (96.25 > 93.5).
    workout("2026-11-04", [set({ weight: 82.5, reps: 5 })]),
  ];
  const events = rankedRecords(records);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].kinds, ["e1rm"]);
  const badge = recordBadges(events).get(records[1].id)!;
  assert.deepEqual(badge, { count: 1, top: "e1rm", quiet: true });
});

test("warm-ups never count; drops count for weight but not for reps or e1RM", () => {
  const base = workout("2026-11-01", [set({ weight: 100, reps: 5 })]);
  const warm = workout("2026-11-02", [
    set({ section: "warmup", weight: 120, reps: 10 }),
  ]);
  assert.deepEqual(rankedRecords([base, warm]), []);
  const dropped = workout("2026-11-03", [
    set({ weight: 90, reps: 5 }),
    set({ drop: true, weight: 105, reps: 1 }),
  ]);
  const [event] = rankedRecords([base, dropped]);
  assert.deepEqual(event.kinds, ["heaviest"]);
  // A drop with more reps at 100 kg is not a rep record.
  const dropReps = workout("2026-11-05", [
    set({ weight: 90, reps: 5 }),
    set({ drop: true, weight: 100, reps: 8 }),
  ]);
  assert.deepEqual(rankedRecords([base, dropReps]), []);
});

test("bodyweight reps and added weight count separately; no load, holds and assisted weight do not count as heaviest", () => {
  const bw = (reps: number) => set({ load: "bodyweight", weight: null, reps });
  const plus = (weight: number, reps = 5) =>
    set({ load: "bodyweight", extraWeight: true, weight, reps });
  const records = [
    workout("2026-11-01", [bw(10), plus(10)]),
    workout("2026-11-03", [bw(12), plus(12.5)]),
  ];
  const [event] = rankedRecords(records);
  assert.deepEqual(event.kinds, ["heaviest", "reps"]);
  assert.equal(event.set.weight, 12.5);
  // Holds and sets with no load hold no record.
  const none = (reps: number) => set({ load: "none", weight: null, reps });
  const hold = (seconds: number, weight = 16) =>
    set({ measure: "seconds", weight, reps: seconds });
  assert.deepEqual(
    rankedRecords([
      workout("2026-11-01", [none(10), hold(30)]),
      workout("2026-11-03", [none(20), hold(60, 24)]),
    ]),
    [],
  );
  // Assisted: more reps at the same help is a rep record; less help alone is nothing.
  const assisted = (weight: number, reps: number) =>
    set({ load: "assisted", weight, reps });
  const [rep] = rankedRecords([
    workout("2026-11-01", [assisted(20, 5)]),
    workout("2026-11-03", [assisted(20, 8), assisted(10, 3)]),
  ]);
  assert.deepEqual(rep.kinds, ["reps"]);
});

test("one record per exercise; the badge counts exercises and is loud when any is real", () => {
  const OHP = "builtin:overhead-press";
  const records = [
    workout(
      "2026-11-01",
      [set({ weight: 100 })],
      [{ exerciseId: OHP, sets: [set({ weight: 50, reps: 5 })] }],
    ),
    workout(
      "2026-11-04",
      [set({ weight: 105 })],
      [
        // 47.5 × 8: a better estimate only.
        { exerciseId: OHP, sets: [set({ weight: 47.5, reps: 8 })] },
      ],
    ),
  ];
  const events = workoutRecords(records, records[1].id);
  assert.deepEqual(
    events.map((e) => [e.exerciseId, e.top]),
    [
      [ID, "heaviest"],
      [OHP, "e1rm"],
    ],
  );
  assert.deepEqual(recordBadges(events).get(records[1].id), {
    count: 2,
    top: "heaviest",
    quiet: false,
  });
  const bySet = recordSetKinds(events);
  assert.deepEqual(bySet.get(events[0].set.id), ["heaviest", "e1rm"]);
  assert.equal(recordBadges(events).get(records[0].id), undefined);
});

test("a later record does not take an earlier one away", () => {
  const records = [
    workout("2026-11-01", [set({ weight: 100 })]),
    workout("2026-11-04", [set({ weight: 102.5 })]),
    workout("2026-11-08", [set({ weight: 105 })]),
  ];
  assert.deepEqual(
    rankedRecords(records).map((e) => e.workoutId),
    [records[1].id, records[2].id],
  );
});

test("record words in both languages", () => {
  setCurrentLanguage("en");
  assert.equal(recordBadgeText({ count: 2 }), "2 records");
  assert.equal(recordBadgeText({ count: 1 }), "1 record");
  assert.equal(recordKindShort("heaviest"), "Record");
  assert.equal(
    rankedKindsLabel(["heaviest", "reps"]),
    "Record: Heaviest weight · Rep record",
  );
  setCurrentLanguage("sv");
  assert.equal(recordBadgeText({ count: 2 }), "2 rekord");
  assert.equal(recordKindShort("reps"), "Reps");
  setCurrentLanguage("en");
});

test("a running workout's records are History's, as if it were finished now", () => {
  const first = workout("2026-11-01", [set({ weight: 100, reps: 5 })]);
  const heavy = set({ weight: 102.5, reps: 5 });
  const more = set({ weight: 100, reps: 7 });
  const unchecked = set({ weight: 120, reps: 5, done: false });
  const draft = workout("2026-11-04", [more, heavy, unchecked]);
  (draft.payload as { status: string }).status = "draft";
  const live = liveRankedRecords([first, draft], {
    id: draft.id,
    payload: draft.payload as never,
  });
  // One per exercise: the heaviest weight outranks the rep record; the
  // unchecked 120 kg does not count.
  assert.equal(live.length, 1);
  assert.equal(live[0].top, "heaviest");
  assert.equal(live[0].set.id, heavy.id);
  assert.deepEqual(recordSetKinds(live).get(heavy.id), [
    "heaviest",
    "reps",
    "e1rm",
  ]);
  // Nothing before it: no record.
  assert.equal(
    liveRankedRecords([draft], {
      id: draft.id,
      payload: draft.payload as never,
    }).length,
    0,
  );
  // Editing a finished workout compares with the others, not itself.
  const saved = workout("2026-11-04", [more]);
  const edited = liveRankedRecords([first, saved], {
    id: saved.id,
    payload: saved.payload as never,
  });
  assert.deepEqual(edited[0].kinds, ["reps", "e1rm"]);
});

test("only the heaviest weight is a loud mark; reps and e1RM are quiet", () => {
  assert.equal(quietRecord(["heaviest", "reps"]), false);
  assert.equal(quietRecord(["reps", "e1rm"]), true);
  assert.equal(quietRecord(["e1rm"]), true);
});

test("no e1RM record for a set an earlier or better one matched on weight and reps", () => {
  // The owner's incline press: 32 × 12 last time is left out of the
  // estimate (over 10 reps), so 32 × 8 today out-estimated 10 × 6, yet set 1
  // had just done 32 × 12.
  const today = [
    set({ weight: 20, reps: 10, section: "warmup" }),
    set({ weight: 32, reps: 12 }),
    set({ weight: 32, reps: 8 }),
    set({ weight: 32, reps: 6 }),
  ];
  const records = [
    workout("2026-11-01", [
      set({ weight: 32, reps: 12 }),
      set({ weight: 10, reps: 6 }),
    ]),
    workout("2026-11-04", today),
  ];
  assert.deepEqual(workoutRecords(records, records[1].id), []);
  // The same within one workout: an earlier set that did more holds it off;
  // 32 × 12 is the heaviest record, 32 × 8 no e1RM one.
  const first = [
    workout("2026-11-01", [set({ weight: 10, reps: 6 })]),
    workout("2026-11-04", [
      set({ weight: 32, reps: 12 }),
      set({ weight: 32, reps: 8 }),
    ]),
  ];
  const [only, ...none] = workoutRecords(first, first[1].id);
  assert.deepEqual(only.kinds, ["heaviest"]);
  assert.equal(only.set.reps, 12);
  assert.deepEqual(none, []);
  // A later set at the same weight with more reps holds the e1RM instead.
  const later = [
    workout("2026-11-01", [set({ weight: 30, reps: 5 })]),
    workout("2026-11-04", [
      set({ weight: 32, reps: 5 }),
      set({ weight: 32, reps: 6 }),
    ]),
  ];
  assert.deepEqual(workoutRecords(later, later[1].id)[0].kinds, [
    "heaviest",
    "e1rm",
  ]);
  // An e1RM the earlier sets did not match on both still counts: more
  // weight, fewer reps.
  const heavier = [
    workout("2026-11-01", [set({ weight: 30, reps: 10 })]),
    workout("2026-11-04", [set({ weight: 35, reps: 8 })]),
  ];
  assert.deepEqual(workoutRecords(heavier, heavier[1].id)[0].kinds, [
    "heaviest",
    "e1rm",
  ]);
});

test("a live workout holds the records History gives it once finished", () => {
  // Pseudo-random logs: many ties, same-day workouts and edited old ones.
  let seed = 7;
  const next = (n: number) =>
    (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let round = 0; round < 60; round++) {
    const log: Record<string, RecordDoc> = {};
    for (let i = 0; i < 12; i++) {
      const date = `2026-09-${String(1 + next(9)).padStart(2, "0")}`;
      log[`w${i}`] = {
        id: `w${i}`,
        kind: "workout",
        revision: 1,
        localVersion: 1,
        deleted: next(10) === 0,
        dirty: false,
        payload: {
          name: "Random",
          date,
          duration: null,
          startedAt: null,
          completedAt: Date.parse(date) + next(3),
          status: "completed",
          exercises: ["a", "b"].map((exerciseId) => ({
            id: `${i}${exerciseId}`,
            exerciseId,
            name: `${exerciseId}${next(3)}`,
            sets: Array.from({ length: 1 + next(4) }, (_, n) => ({
              ...newSet(),
              id: `${i}${exerciseId}${n}`,
              done: next(8) > 0,
              section: next(6) ? ("working" as const) : ("warmup" as const),
              load: next(4) ? ("weight" as const) : ("bodyweight" as const),
              weight: 40 + 2.5 * next(8),
              reps: 1 + next(14),
            })),
          })),
        },
      } as RecordDoc;
    }
    const { records } = shareRecords(emptyState(), {
      ...emptyState(),
      records: log,
    });
    const id = `w${next(12)}`;
    const record = records[id];
    if (record.kind !== "workout" || record.deleted) continue;
    assert.deepEqual(
      liveRankedRecords(records, { id, payload: record.payload }),
      rankedRecords(records).filter((event) => event.workoutId === id),
    );
  }
});
