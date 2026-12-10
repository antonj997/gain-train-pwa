// P3 Muskler, volym och Framsteg's own checks (v6 plan, Task 3.11; spec
// §D1–D4, §F1–F4, §H3). The harness has already run the common checks on the
// five pages and runs them again on what this module leaves on screen.
//
// - Framsteg: the volume card's group rows are 44 px and the fold-out rows
//   28 px; every map muscle appears in exactly one fold-out (24 names).
// - The map: in dark theme the panel is rgb(47, 55, 70); the hip flexor
//   shape is on the front.
// - The exercise page: Nu and Förra side by side without overflow.
// - Plan status: F3's "Lägg till rodd på lördag" becomes "✓ Tillagt …", and
//   Ångra brings the link back.
const PLAN = "/library/plan/00000000-0000-4000-8000-000000000001";

module.exports = async ({ page, theme, width, check, shot, visit }) => {
  // ---- D1: the volume card on Framsteg ----
  await visit("/progress");
  // ---- A lift goal ready to test: the green box under the bar, and
  // Justera and the exercise as two buttons at the foot.
  {
    await visit("/progress/goals");
    const goal = page.locator(".goal-card.is-lift").first();
    await goal.waitFor();
    await goal.scrollIntoViewIfNeeded();
    const order = await goal.evaluate((el) => {
      const at = (sel) => {
        const node = el.querySelector(sel);
        return node ? node.getBoundingClientRect().top : null;
      };
      return {
        bar: at(".goal-bar"),
        ready: at(".goal-ready"),
        cols: at(".goal-cols"),
      };
    });
    check(
      "a goal ready to test shows the green box between the bar and the numbers",
      order.ready !== null &&
        order.bar < order.ready &&
        order.ready < order.cols,
      JSON.stringify(order),
    );
    const actions = goal.locator(".goal-actions");
    const tops = await actions.evaluate((el) =>
      [...el.children].map((c) => Math.round(c.getBoundingClientRect().top)),
    );
    check(
      "the goal's foot has Justera and the exercise side by side",
      (await actions.getByRole("button", { name: "Justera" }).isVisible()) &&
        (await actions.getByRole("link", { name: /Knäböj/ }).isVisible()) &&
        tops.length === 2 &&
        tops[0] === tops[1],
      tops.join(","),
    );
    await shot("goal-ready");
    await actions.getByRole("button", { name: "Justera" }).click();
    await page.locator('[role="dialog"]').waitFor();
    check(
      "Justera opens the goal's editor",
      await page.locator('[role="dialog"]').isVisible(),
    );
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    await visit("/progress");
  }
  const card = page.locator(".vol-card").first();
  await card.waitFor();
  const groupHeights = await card.evaluate((el) =>
    [
      ...el.querySelectorAll(":scope > .vol-groups > .vol-group > .vol-row"),
    ].map((row) => Math.round(row.getBoundingClientRect().height)),
  );
  check(
    "Framsteg's group rows are 44 px",
    groupHeights.length > 0 && groupHeights.every((h) => h === 44),
    groupHeights.join(","),
  );
  // Open every group, the collapsed row first, then the groups inside it.
  for (let round = 0; round < 3; round++) {
    const closed = card.locator('.vol-row[aria-expanded="false"]');
    const count = await closed.count();
    if (!count) break;
    for (let i = 0; i < count; i++) await closed.first().click();
    await page.waitForTimeout(400);
  }
  const fold = await card.evaluate((el) => {
    const rows = [...el.querySelectorAll(".vol-muscle")];
    return {
      heights: rows.map((r) => Math.round(r.getBoundingClientRect().height)),
      names: rows.map((r) => r.querySelector(".vol-name").textContent.trim()),
    };
  });
  check(
    "the fold-out rows are 28 px",
    fold.heights.length > 0 && fold.heights.every((h) => h === 28),
    [...new Set(fold.heights)].join(","),
  );
  check(
    "every map muscle appears in exactly one fold-out (24 names)",
    fold.names.length === 24 && new Set(fold.names).size === 24,
    `${fold.names.length} rows, ${new Set(fold.names).size} names`,
  );
  await shot("p3-framsteg-volume");

  // ---- D2: the exercise page ----
  await visit("/exercise/builtin:bench-press");
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll(".compare-box")].map((b) => {
      const r = b.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        left: r.left,
        right: r.right,
        overflow: b.scrollWidth > b.clientWidth + 1,
      };
    }),
  );
  check(
    "the exercise page shows Nu and Förra side by side",
    boxes.length === 2 &&
      boxes[0].top === boxes[1].top &&
      boxes[0].right <= boxes[1].left &&
      !boxes.some((b) => b.overflow) &&
      boxes[1].right <= width,
    JSON.stringify(boxes),
  );
  const history = await page.getByText("finns under Historik").count();
  check("the exercise page leads to Historik", history === 1, String(history));
  // The map row opens the map in a sheet, with the hip flexors on the front.
  await page.locator(".exercise-map-row").click();
  await page.locator(".dialog-content .muscle-map").waitFor();
  const map = await page.evaluate(() => {
    const panel = document.querySelector(".dialog-content .muscle-map");
    return {
      panel: getComputedStyle(panel).backgroundColor,
      hip: panel.querySelectorAll('path[data-muscle="hipFlexors"]').length,
    };
  });
  check(
    "the hip flexor shape is on the front of the map",
    map.hip === 2,
    String(map.hip),
  );
  if (theme === "dark")
    check(
      "in dark theme the map panel is rgb(47, 55, 70)",
      map.panel === "rgb(47, 55, 70)",
      map.panel,
    );
  await shot("p3-exercise-map");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  // ---- F3: the coach box on plan status ----
  await visit(PLAN);
  const row = page.getByRole("button", { name: "Lägg till rodd på lördag" });
  const offered = await row.count();
  check("F3 offers Lägg till rodd på lördag", offered === 1, String(offered));
  if (offered) {
    await row.scrollIntoViewIfNeeded();
    await row.click();
    const done = page.locator(".coach-done", { hasText: "Tillagt" });
    await done.waitFor({ timeout: 4000 }).catch(() => {});
    const doneText = (await done.count())
      ? (await done.first().textContent()).trim()
      : "";
    check(
      'the action becomes "✓ Tillagt …"',
      /^Tillagt i lördagens Tryckpass$/.test(doneText) &&
        (await done.first().locator("svg").count()) === 1,
      doneText,
    );
    await shot("p3-plan-coach-done");
    const undo = page.getByRole("button", { name: "Ångra" }).first();
    await undo.click();
    await page.waitForTimeout(600);
    const back = await page
      .getByRole("button", { name: "Lägg till rodd på lördag" })
      .count();
    check("Ångra brings the action back", back === 1, String(back));
  }
  // The gap warning's "Se volymen" scrolls to the volume card.
  const warning = await page.locator(".plan-gap-warning").count();
  check("F2 warns about the missing pull", warning === 1, String(warning));
  await shot("p3-plan-status");
};
