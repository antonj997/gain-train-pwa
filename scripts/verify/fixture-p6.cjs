// P6 Sport's fixture additions (v6 plan, Task 6.8). The harness passes the
// common fixture (fixture.cjs) and uses what this returns.
//
// - This week's Monday (16 November) is planned Tryckpass with no workout:
//   the plan's move to Tuesday and Tuesday's Tryckpass are taken out.
// - No workout runs today, so Train shows the Today card (Benpass planned)
//   with its ⋯, and "Logga pass" (Pass | Sport) under "Tomt pass".
// - Golf on Thursday 12 November, next to that day's Benpass: the sheet's
//   "Senast" has a sport, and the compact calendar has a day with two
//   workouts (its 12 px square shows the mark, not a number).
const { ids, uuid } = require("./fixture.cjs");

const GOLF = uuid(9001);

module.exports = (fixture) => {
  const records = fixture.state.records;
  const plan = records[ids.plan];
  plan.payload.overrides = {};
  delete records[ids.draft];
  for (const [key, r] of Object.entries(records))
    if (r.kind === "workout" && r.payload.date === "2026-11-17")
      delete records[key];
  const at = new Date("2026-11-12T19:00:00+01:00").getTime();
  records[GOLF] = {
    id: GOLF,
    kind: "workout",
    revision: 1,
    localVersion: 1,
    dirty: false,
    deleted: false,
    payload: {
      schemaVersion: 2,
      name: "Golf",
      date: "2026-11-12",
      duration: 120,
      startedAt: null,
      createdAt: at,
      completedAt: at,
      status: "completed",
      exercises: [
        {
          id: uuid(9002),
          exerciseId: "builtin:golf",
          name: "Golf",
          sets: [
            {
              id: uuid(9003),
              reps: null,
              weight: null,
              load: "weight",
              measure: "cardio",
              section: "working",
              done: true,
              durationSec: 7200,
            },
          ],
        },
      ],
      plan: { planId: ids.plan, week: 4, weeks: 8 },
    },
  };
  return fixture;
};
