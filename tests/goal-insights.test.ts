import test from "node:test";
import assert from "node:assert/strict";
import type { Goal, RecordDoc, WorkoutSet } from "../src/data/model";
import { goalInsight, goalSeries } from "../src/data/goals";
import {
  deadline,
  goalPace,
  likelyRange,
  projectedDate,
  trendPerDay,
  type GoalPoint,
} from "../src/lib/goal-pace";
import { shiftDate } from "../src/lib/dates";
import { weeklyGoalStats } from "../src/lib/week-summary";

const near = (actual: number | null, expected: number, within = 1e-6) =>
  assert.ok(
    actual !== null && Math.abs(actual - expected) < within,
    `${actual} is not ${expected}`,
  );

// Monday 26 October 2026 starts the current week; today is Thursday the 29th.
const NOW = "2026-10-29";
const monday = "2026-10-26";
const week = (weeksAgo: number, day = 0) =>
  shiftDate(monday, -7 * weeksAgo + day);

test("weekly stats: this week, days left and the 12-week series", () => {
  const dates = [week(0), week(0, 2), week(1), week(1, 1), week(1, 3)];
  const s = weeklyGoalStats(dates, 3, NOW);
  assert.equal(s.done, 2);
  assert.equal(s.daysLeft, 4); // Thursday to Sunday
  assert.equal(weeklyGoalStats(dates, 3, "2026-11-01").daysLeft, 1);
  assert.equal(weeklyGoalStats(dates, 3, monday).daysLeft, 7);
  assert.equal(s.series.length, 12);
  assert.equal(s.series[11].start, monday);
  assert.equal(s.series[11].current, true);
  assert.deepEqual(
    s.series.slice(-2).map((w) => [w.workouts, w.met, w.tracked]),
    [
      [3, true, true],
      [2, false, true],
    ],
  );
  // Weeks before the first workout are not tracked.
  assert.equal(s.series[9].tracked, false);
});

test("weekly hit rate counts finished weeks from the first workout only", () => {
  // Trained for 6 finished weeks: met, missed, met, met, missed, met (oldest first).
  const counts = [3, 1, 4, 3, 0, 3];
  const dates = counts.flatMap((n, i) =>
    Array.from({ length: n }, (_, d) => week(6 - i, d)),
  );
  // An empty week with no workouts still counts once training has started.
  dates.push(week(6, 6));
  const s = weeklyGoalStats(dates, 3, NOW);
  assert.deepEqual(s.last4, { met: 3, of: 4 });
  assert.deepEqual(s.last12, { met: 4, of: 6 });
  assert.equal(s.streak, 1);
  assert.equal(s.best, 2);
  // The running week is never counted, met or not.
  const withThisWeek = [...dates, week(0), week(0, 1), week(0, 2)];
  const t = weeklyGoalStats(withThisWeek, 3, NOW);
  assert.deepEqual(t.last4, { met: 3, of: 4 });
  assert.equal(t.streak, 2);
  assert.equal(t.best, 2);
});

test("weekly stats with no workouts, or only this week's", () => {
  const empty = weeklyGoalStats([], 3, NOW);
  assert.deepEqual(
    [empty.done, empty.last4, empty.last12, empty.streak, empty.best],
    [0, { met: 0, of: 0 }, { met: 0, of: 0 }, 0, 0],
  );
  assert.ok(empty.series.every((w) => !w.tracked && w.workouts === 0));
  const fresh = weeklyGoalStats([week(0)], 1, NOW);
  assert.deepEqual(fresh.last4, { met: 0, of: 0 });
  assert.equal(fresh.streak, 1);
  assert.equal(fresh.best, 1);
  // Future dates are ignored.
  assert.equal(weeklyGoalStats([week(-1)], 1, NOW).done, 0);
});

test("best streak finds the longest run, even an old one", () => {
  const dates = [10, 9, 8, 7, 5, 2].map((n) => week(n));
  const s = weeklyGoalStats(dates, 1, NOW, 12);
  assert.equal(s.best, 4);
  assert.equal(s.streak, 0);
  assert.deepEqual(s.last12, { met: 6, of: 10 });
});

test("deadline: days left, due today, overdue", () => {
  assert.deepEqual(deadline(12), { kind: "left", days: 12 });
  assert.deepEqual(deadline(0), { kind: "today" });
  assert.deepEqual(deadline(-3), { kind: "overdue", days: 3 });
});

const line = (perDay: number, from: string, days: number[], start = 100) =>
  days.map((d) => ({ date: shiftDate(from, d), value: start + perDay * d }));

test("the trend is a least-squares fit over the last six weeks", () => {
  const points = line(0.1, "2026-09-20", [0, 7, 14, 21, 28, 35]);
  near(trendPerDay(points, "2026-10-29"), 0.1);
  // Readings older than six weeks are left out.
  const old: GoalPoint[] = [{ date: "2026-06-01", value: 500 }, ...points];
  near(trendPerDay(old, "2026-10-29"), 0.1);
  // Noise around a falling line.
  const noisy = [
    { date: "2026-10-01", value: 90.4 },
    { date: "2026-10-08", value: 89.4 },
    { date: "2026-10-15", value: 89.1 },
    { date: "2026-10-22", value: 87.9 },
  ];
  const slope = trendPerDay(noisy, "2026-10-29")!;
  assert.ok(slope < -0.1 && slope > -0.15, String(slope));
});

test("the trend needs three readings over two weeks", () => {
  assert.equal(trendPerDay([], NOW), null);
  assert.equal(trendPerDay(line(1, "2026-10-01", [0, 20]), NOW), null);
  assert.equal(trendPerDay(line(1, "2026-10-20", [0, 3, 6]), NOW), null);
  near(trendPerDay(line(1, "2026-10-10", [0, 7, 14]), NOW), 1);
  // A flat line is a trend of zero, not missing.
  near(trendPerDay(line(0, "2026-10-10", [0, 7, 14]), NOW), 0);
});

test("pace compares the trend with the rate needed, in both directions", () => {
  // 10 kg to go in 70 days needs 1 kg a week.
  const up = { current: 100, target: 110, daysLeft: 70 };
  assert.equal(goalPace({ ...up, perDay: 1 / 7 })?.kind, "on-track");
  assert.equal(goalPace({ ...up, perDay: 2 / 7 })?.kind, "ahead");
  const behind = goalPace({ ...up, perDay: 0.5 / 7 });
  assert.equal(behind?.kind, "behind");
  near(behind && "needed" in behind ? behind.needed : null, 1);
  near(behind && "trend" in behind ? behind.trend : null, 0.5);
  assert.equal(goalPace({ ...up, perDay: -0.1 })?.kind, "behind");
  // Losing weight: 90 to 80 in 70 days, falling 1 kg a week is on track.
  const down = { current: 90, target: 80, daysLeft: 70 };
  assert.equal(goalPace({ ...down, perDay: -1 / 7 })?.kind, "on-track");
  assert.equal(goalPace({ ...down, perDay: 1 / 7 })?.kind, "behind");
  // No trend yet, nothing left to do, or no days left.
  assert.deepEqual(goalPace({ ...up, perDay: null }), { kind: "unknown" });
  assert.equal(goalPace({ ...up, current: 110, perDay: 0.1 }), null);
  assert.equal(goalPace({ ...up, current: null, perDay: 0.1 }), null);
  assert.equal(goalPace({ ...up, daysLeft: 0, perDay: 0.1 }), null);
  assert.equal(goalPace({ ...up, daysLeft: -4, perDay: 0.1 }), null);
});

test("the projected date follows the trend to the target", () => {
  assert.equal(
    projectedDate({ current: 100, target: 110, perDay: 0.5, today: NOW }),
    shiftDate(NOW, 20),
  );
  assert.equal(
    projectedDate({ current: 90, target: 80, perDay: -0.25, today: NOW }),
    shiftDate(NOW, 40),
  );
  // Rounded up to a whole day.
  assert.equal(
    projectedDate({ current: 100, target: 101, perDay: 0.3, today: NOW }),
    shiftDate(NOW, 4),
  );
  for (const perDay of [0, -0.5, null])
    assert.equal(
      projectedDate({ current: 100, target: 110, perDay, today: NOW }),
      null,
    );
  // Too far away to be useful.
  assert.equal(
    projectedDate({ current: 100, target: 110, perDay: 0.001, today: NOW }),
    null,
  );
  assert.equal(
    projectedDate({ current: 110, target: 110, perDay: 1, today: NOW }),
    null,
  );
});

const workout = (
  date: string,
  sets: Partial<WorkoutSet>[],
  exerciseId = "builtin:bench-press",
): RecordDoc => ({
  id: crypto.randomUUID(),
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
      {
        id: crypto.randomUUID(),
        exerciseId,
        name: "Bench Press",
        sets: sets.map((s) => ({
          id: crypto.randomUUID(),
          reps: 1,
          weight: 100,
          load: "weight",
          section: "working",
          done: true,
          ...s,
        })),
      },
    ],
  },
});
const createdOn = (date: string) => new Date(date + "T12:00:00").getTime();
const benchGoal = (change: Partial<Goal> = {}): Goal => ({
  kind: "lift",
  targetKg: 110,
  reps: 1,
  exerciseId: "builtin:bench-press",
  exerciseName: "Bench Press",
  byDate: "2026-12-10",
  createdAt: createdOn("2026-09-20"),
  ...change,
});

// Weekly singles from Thursday 3 September, 95 kg up a kilo a week, to 103 today.
const weekly = (from: string, count: number) =>
  Array.from({ length: count }, (_, n) => shiftDate(from, 7 * n));

test("a lift goal's insight: start, sparkline since start, smoothed trend, pace and projection", () => {
  const records = weekly("2026-09-03", 9).map((date, n) =>
    workout(
      date,
      date === "2026-09-24"
        ? [{ weight: 95 + n }, { weight: 85, reps: 3 }] // 93.5: the 98 single is the day's best
        : [{ weight: 95 + n }],
    ),
  );
  const i = goalInsight(benchGoal(), records, { bodyWeightKg: null }, NOW);
  assert.equal(i.progress.start, 97); // the best by 20 September
  assert.equal(i.progress.current, 103);
  near(i.progress.fraction, 6 / 13);
  assert.deepEqual(
    i.sinceStart.map((p) => [p.date, p.value]),
    [
      ["2026-09-20", 97],
      ["2026-09-24", 98],
      ["2026-10-01", 99],
      ["2026-10-08", 100],
      ["2026-10-15", 101],
      ["2026-10-22", 102],
      ["2026-10-29", 103],
    ],
  );
  // Last four weeks 101.5 against 97.5 before: about 4 % up, a kilo a week.
  const s = i.strength!;
  assert.equal(s.trend.status, "up");
  near(i.perDay, 1 / 7);
  assert.deepEqual(i.deadline, { kind: "left", days: 42 });
  // Carried on to 10 December the trend gets to 109: not on pace.
  assert.equal(s.pace, "off");
  assert.equal(i.pace, null);
  assert.equal(i.projected, "2026-12-17");
  assert.equal(s.ready, null);
  // On pace with a later date.
  const later = goalInsight(
    benchGoal({ byDate: "2026-12-31" }),
    records,
    { bodyWeightKg: null },
    NOW,
  );
  assert.equal(later.strength?.pace, "on");
});

test("a multi-rep or estimated goal is measured in estimated 1RM", () => {
  const goal = benchGoal({ targetKg: 100, reps: 5 }); // e1RM target 116.7
  const records = weekly("2026-09-10", 7).map((date, n) =>
    workout(date, [{ weight: 90 + 2.5 * n, reps: 5 }]),
  );
  const i = goalInsight(goal, records, { bodyWeightKg: null }, NOW);
  assert.equal(i.progress.unit, "kg e1RM");
  near(i.progress.target, 100 * (1 + 5 / 30));
  // 2.5 kg × (1 + 5/30) a week.
  near(i.perDay! * 7, 2.5 * (1 + 5 / 30), 1e-6);
  assert.equal(
    goalSeries(goal, records, { bodyWeightKg: null }, NOW).length,
    7,
  );
  const estimated = benchGoal({ targetKg: 120, reps: 1, estimated: true });
  const e = goalInsight(estimated, records, { bodyWeightKg: null }, NOW);
  assert.equal(e.progress.unit, "kg e1RM");
  near(e.progress.target, 120);
});

test("a goal without data has no trend and says so", () => {
  const i = goalInsight(benchGoal(), [], { bodyWeightKg: null }, NOW);
  assert.equal(i.progress.current, null);
  assert.equal(i.perDay, null);
  assert.equal(i.pace, null);
  assert.equal(i.projected, null);
  assert.deepEqual(i.sinceStart, []);
  assert.equal(i.strength?.trend.status, "insufficient");
  assert.equal(i.strength?.pace, null);
  const one = goalInsight(
    benchGoal(),
    [workout("2026-10-20", [{ weight: 100 }])],
    { bodyWeightKg: null },
    NOW,
  );
  assert.equal(one.strength?.trend.status, "insufficient");
  assert.equal(one.strength?.pace, null);
  assert.equal(one.projected, null);
});

const cut = (change: Partial<Goal> = {}): Goal => ({
  kind: "bodyweight",
  targetKg: 80,
  startKg: 90,
  byDate: "2026-12-31",
  createdAt: createdOn("2026-09-20"),
  ...change,
});
const bwWorkout = (date: string, kg: number) =>
  workout(
    date,
    [{ load: "bodyweight", weight: null, reps: 8, bodyWeightKg: kg }],
    "builtin:pull-up",
  );

test("a bodyweight goal reads the start, bodyweight sets and today's weight, going down", () => {
  const records = [
    bwWorkout("2026-09-01", 91), // before the goal: in the trend, not the sparkline
    bwWorkout("2026-10-01", 88.6),
    bwWorkout("2026-10-15", 87.2),
  ];
  const series = goalSeries(cut(), records, { bodyWeightKg: 86 }, NOW);
  assert.deepEqual(
    series.map((p) => [p.date, p.value]),
    [
      ["2026-09-01", 91],
      ["2026-09-20", 90],
      ["2026-10-01", 88.6],
      ["2026-10-15", 87.2],
      [NOW, 86],
    ],
  );
  const i = goalInsight(cut(), records, { bodyWeightKg: 86 }, NOW);
  assert.equal(i.sinceStart.length, 4);
  near(i.progress.fraction, 0.4);
  assert.ok(i.perDay! < 0, String(i.perDay));
  // 6 kg in 63 days needs 0.67 kg a week; the trend falls about 0.8.
  assert.equal(i.pace?.kind, "on-track");
  assert.ok(i.projected && i.projected < "2026-12-31", String(i.projected));
});

test("a bodyweight goal whose start equals the target, and an overdue one", () => {
  const same = goalInsight(cut({ startKg: 80 }), [], { bodyWeightKg: 80 }, NOW);
  assert.equal(same.progress.met, true);
  assert.equal(same.pace, null);
  const late = goalInsight(
    cut({ byDate: "2026-10-20" }),
    [],
    { bodyWeightKg: 85 },
    NOW,
  );
  assert.deepEqual(late.deadline, { kind: "overdue", days: 9 });
  assert.equal(late.pace, null);
  const today = goalInsight(
    cut({ byDate: NOW }),
    [],
    { bodyWeightKg: 85 },
    NOW,
  );
  assert.deepEqual(today.deadline, { kind: "today" });
  // Without a weight in the profile there is nothing to pace from.
  const none = goalInsight(cut(), [], { bodyWeightKg: null }, NOW);
  assert.equal(none.pace, null);
  assert.equal(none.projected, null);
});

// v6 D4: three numbers, a pace line and the likely range (the mockup's bench press).
const D4_TODAY = "2026-11-19";
const d4Goal = (): Goal =>
  benchGoal({
    targetKg: 100,
    reps: 5,
    byDate: "2027-01-03",
    createdAt: createdOn("2026-10-26"),
  });
const d4Records = [
  workout("2026-10-26", [{ weight: 75, reps: 6 }]),
  workout("2026-11-17", [{ weight: 82.5, reps: 5 }]),
];

test("the likely range runs from 1 % 1RM a week to your own rate", () => {
  const i = goalInsight(d4Goal(), d4Records, { bodyWeightKg: null }, D4_TODAY);
  const range = likelyRange({
    start: i.progress.start,
    startDate: "2026-10-26",
    current: i.progress.current,
    target: i.progress.target,
    today: D4_TODAY,
    byDate: "2027-01-03",
  })!;
  assert.equal(Math.round(i.progress.start), 90);
  assert.equal(Math.round(i.progress.current!), 96);
  assert.equal(Math.round(range.lo), 102);
  assert.equal(Math.round(range.hi), 108);
  assert.equal(range.date, "2027-01-03");
  assert.equal(range.rate!.toFixed(1), "1.8");
  // The mockup rounds now and the target first (96, 117) and reads 3,3.
  assert.equal(range.need.toFixed(1), "3.2");
  // Over about 1 % 1RM a week is an ambitious goal.
  assert.equal(range.ambitious, true);
  // Nothing to show without a reading, or once the date has passed.
  assert.equal(
    likelyRange({
      ...range,
      start: 90,
      startDate: "2026-10-26",
      current: null,
      target: 117,
      today: D4_TODAY,
      byDate: "2027-01-03",
    }),
    null,
  );
  assert.equal(
    likelyRange({
      start: 90,
      startDate: "2026-10-26",
      current: 96,
      target: 117,
      today: "2027-01-04",
      byDate: "2027-01-03",
    }),
    null,
  );
});

test("a lift goal card: three numbers, a pace line and the likely range", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { MemoryRouter } = await import("react-router-dom");
  const { loadComponent } = await import("./helpers/render");
  const { createRequire } = await import("node:module");
  const LiftGoalCard = await loadComponent(
    "@/components/goals/LiftGoalCard.tsx",
  );
  const cjs = createRequire(import.meta.url)("../src/i18n/index.ts") as {
    setCurrentLanguage: (language: "en" | "sv") => void;
  };
  cjs.setCurrentLanguage("sv");
  try {
    const goal = { ...d4Goal(), id: "g1" };
    const insight = goalInsight(
      goal,
      d4Records,
      { bodyWeightKg: null },
      D4_TODAY,
    );
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(LiftGoalCard, {
          card: { goal, insight },
          onOpen: () => {},
          today: D4_TODAY,
        }),
      ),
    );
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    for (const part of [
      "Start",
      "Nu",
      "Mål",
      "≈ 90",
      "≈ 96",
      "Takt 1,8 kg i veckan",
      "Krävs 3,2",
      "Trolig nivå 3 jan ≈ 102–108",
      "Ambitiöst mål",
      "Före 3 jan 2027",
    ])
      assert.ok(text.includes(part), part);
    // The working-out sits behind ⓘ, not in a text box.
    assert.ok(!text.includes("Intervallet går från"));
    assert.match(html, /aria-label="Hur räknas trolig nivå\?"/);
  } finally {
    cjs.setCurrentLanguage("en");
  }
});
