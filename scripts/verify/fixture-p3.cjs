// P3 Muskler, volym och Framsteg's fixture additions (v6 plan, Task 3.11).
// The harness passes the common fixture (fixture.cjs) and uses what this
// returns.
//
// - Styrkeblock also plans Tryckpass on Saturdays, as the mockup's plan
//   does, so F3's coach box offers "Lägg till rodd på lördag": the week has
//   no pulling, and Saturday is the next planned day after today.
const { ids } = require("./fixture.cjs");

module.exports = (fixture) => {
  const plan = fixture.state.records[ids.plan];
  plan.payload.template = [
    [ids.tryckpass, null, null, ids.benpass, null, ids.tryckpass, null],
  ];
  return fixture;
};
