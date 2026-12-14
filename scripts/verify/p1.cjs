// P1 Passet's own checks (v6 plan, Task 1.13), on the running workouts the
// fixture holds (fixture.cjs, fixture-p1.cjs):
//
// - the pad and RIR: RIR mode is exactly as tall as the kg pad (decision 5);
//   the slider follows ArrowRight, Home and End in aria-valuetext;
// - the set row: the RIR box only with "gt-ask-rir"; a swipe removes a set
//   with no Ångra; a tap on a checked set shows the toast and moves no row;
// - coach and drops: the B13 fatigue row lowers to 20 and folds; "+ Drop"
//   adds 40 after 50;
// - finishing: nothing checked opens "Inga set är ikryssade"; all checked
//   gives Avsluta its fill.
//
// The heavy interactions run once per engine (390 px, light); the rest in
// every combination. The common checks run on the workout screen with the
// pad open and in RIR mode too.
const { uuid } = require("./fixture.cjs");
const { P1 } = require("./fixture-p1.cjs");

const MAIN = uuid(5);
const settle = (page, ms = 350) => page.waitForTimeout(ms);

module.exports = async ({ page, width, theme, check, shot, visit, common }) => {
  const full = width === 390 && theme === "light";

  // ---- The workout screen as it opens ----
  await visit(`/workout/${MAIN}`);
  check(
    "the exercise heading names the equipment and its step",
    await page.evaluate(() =>
      [...document.querySelectorAll(".ex-meta")].some((el) =>
        /±/.test(el.textContent),
      ),
    ),
  );
  check(
    "no RIR box while RIR is off",
    (await page.locator(".set-rir-box").count()) === 0,
  );
  await common("Passet");
  await shot("passet");

  // ---- A planned day type's suggestions lead the picker's list as a group
  // of their own; they are not a filter, so the rest is listed too.
  if (full) {
    // Away first, so the workout page mounts afresh and reads the state.
    await page.evaluate(() => {
      history.pushState({ usr: null, key: "home", idx: 1 }, "", "/");
      dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    });
    await settle(page, 600);
    await page.evaluate((id) => {
      history.pushState(
        { usr: { suggest: ["Back"] }, key: "suggest", idx: 2 },
        "",
        `/workout/${id}`,
      );
      dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    }, MAIN);
    await page.locator(".picker-list").waitFor();
    await settle(page, 400);
    await shot("picker-forslag");
    const titles = await page.evaluate(() =>
      [...document.querySelectorAll(".picker-list .group-title")].map(
        (el) => el.textContent,
      ),
    );
    check(
      "the picker lists Förslag first, then the other exercises",
      titles[0] === "Förslag" && titles.includes("A–Ö"),
      titles.join(" | "),
    );
    check(
      "no Förslag filter chip",
      (await page.locator(".filter-chip", { hasText: "Förslag" }).count()) ===
        0,
    );
    await page.keyboard.press("Escape");
    await settle(page);
    await visit(`/workout/${MAIN}`);
  }

  // ---- Turning the phone: the rows are laid out afresh once it settles
  // (relayout-on-rotate.ts), and come back as tall as before, with no
  // inline style left behind.
  if (full) {
    const rowHeights = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".set-line")].map((row) =>
          Math.round(row.getBoundingClientRect().height),
        ),
      );
    const before = await rowHeights();
    const size = page.viewportSize();
    await page.setViewportSize({ width: 844, height: 390 });
    await settle(page, 900);
    await page.setViewportSize(size);
    await settle(page, 900);
    const after = await rowHeights();
    check(
      "after turning to landscape and back the set rows are as tall as before",
      before.length > 0 && before.join() === after.join(),
      `${before} → ${after}`,
    );
    check(
      "the relayout leaves no inline style on the rows",
      await page.evaluate(() =>
        [...document.querySelectorAll(".set-line")].every(
          (row) => !row.style.display && !row.style.columnGap,
        ),
      ),
    );
  }

  // ---- The Set sheet: Typ and Belastning chosen right there, no row to open.
  const badge = page
    .locator('.set-line:not(.is-done) .set-badge[data-tone="working"]')
    .first();
  await badge.scrollIntoViewIfNeeded();
  await badge.click();
  await page.locator('[role="dialog"]').waitFor();
  await page.waitForTimeout(400);
  const sheet = page.locator('[role="dialog"]');
  check(
    "Set sheet: Typ and Belastning show their choices without opening a row",
    (await sheet.getByRole("radio", { name: "Arbetsset" }).isVisible()) &&
      (await sheet.getByRole("radio", { name: "Vikt" }).isVisible()) &&
      (await sheet.getByText("Typ", { exact: true }).isVisible()) &&
      (await sheet.getByText("Belastning", { exact: true }).isVisible()),
  );
  await common("Set sheet");
  await shot("set-sheet");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // ---- RIR per exercise: its ⋯ switches it on for that exercise alone
  // while Settings has it off, and off again.
  if (full) {
    const firstCard = page.locator(".ex-card").first();
    const rirSwitch = () =>
      page.getByRole("switch", { name: /Fråga efter RIR/ });
    await firstCard.getByRole("button", { name: /^Alternativ för/ }).click();
    await rirSwitch().waitFor();
    await settle(page);
    await shot("exercise-menu-rir");
    check(
      "the exercise's ⋯ has a Fråga efter RIR switch, off by default",
      (await rirSwitch().getAttribute("aria-checked")) === "false",
    );
    await rirSwitch().click();
    await page.keyboard.press("Escape");
    await settle(page, 600);
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll(".ex-card")].map(
        (card) => card.querySelectorAll(".set-rir-box").length,
      ),
    );
    check(
      "switched on in one exercise's ⋯, only that exercise asks for RIR",
      boxes[0] > 0 && boxes.slice(1).every((n) => n === 0),
      boxes.join(","),
    );
    await firstCard.getByRole("button", { name: /^Alternativ för/ }).click();
    await rirSwitch().waitFor();
    await rirSwitch().click();
    await page.keyboard.press("Escape");
    await settle(page, 600);
    check(
      "switched off again, no exercise asks for RIR",
      (await page.locator(".set-rir-box").count()) === 0,
    );
  }

  // ---- The card's avatar opens the exercise at a glance over the workout:
  // the muscle map, the latest result, the star; closing it stays put.
  if (full) {
    const before = page.url();
    await page
      .locator(".ex-card")
      .first()
      .getByRole("button", { name: /^Visa / })
      .click();
    const info = page.locator('[role="dialog"].exercise-info-sheet');
    await info.waitFor();
    await settle(page, 400);
    check(
      "the avatar opens the exercise with its muscle map and latest result",
      (await info.locator(".muscle-map svg").count()) > 0 &&
        (await info.locator(".overview-card").count()) > 0 &&
        (await info.getByRole("button", { name: /favorit/ }).count()) === 1,
    );
    check(
      "it shows Nuvarande 1RM (best of 30 days) and the chart's key",
      /Nuvarande 1RM ≈ 114 kg/.test(
        (await info.locator(".overview-estimate").textContent()) ?? "",
      ) &&
        (await info.locator(".trend-key").isVisible()) &&
        (await info.locator(".trend-point.is-session").count()) > 0,
      (await info.locator(".overview-estimate").textContent()) ?? "",
    );
    await shot("exercise-info");
    const star = info.getByRole("button", { name: /favorit/ });
    const pressed = await star.getAttribute("aria-pressed");
    await star.click();
    await settle(page, 300);
    check(
      "the star in it marks the exercise as a favourite",
      (await star.getAttribute("aria-pressed")) !== pressed,
    );
    await star.click();
    await page.keyboard.press("Escape");
    await settle(page, 500);
    check(
      "closing it leaves you in the workout",
      page.url() === before &&
        (await page.locator(".exercise-info-sheet").count()) === 0 &&
        (await page.locator(".ex-card").first().isVisible()),
    );
  }

  // ---- The pad: kg mode, then RIR mode, the same height ----
  await page.evaluate(() => localStorage.setItem("gt-ask-rir", "true"));
  await visit(`/workout/${MAIN}`);
  check(
    "the RIR box shows with gt-ask-rir",
    (await page.locator(".set-rir-box").count()) > 0,
  );
  // Beside RIR, Previous is short ("97,5" / "× 5"): at most two lines.
  const tall = await page.evaluate(() =>
    [...document.querySelectorAll(".set-line.has-rir .set-previous")]
      .filter((cell) => !cell.querySelector(".set-target"))
      .filter((cell) => {
        // The distinct line tops of its visible text (not the sr-only).
        const tops = new Set();
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        for (let node; (node = walker.nextNode());) {
          if (node.parentElement.closest(".sr-only")) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) tops.add(Math.round(r.top));
        }
        return tops.size > 2;
      })
      .map((cell) => cell.textContent),
  );
  check(
    "beside RIR, Previous takes at most two lines",
    !tall.length,
    tall.join(" | "),
  );
  await shot("rir-rows");
  // The squat's first open set: its kg field opens the pad.
  const openRow = page.locator(".set-line:not(.is-done)").first();
  await openRow.locator('[data-pad-field="weight"]').click();
  await page.waitForSelector(".number-pad-grid");
  await settle(page, 500);
  const padHeight = () =>
    page.evaluate(
      () =>
        document.querySelector(".workout-dock-pad")?.getBoundingClientRect()
          .height ?? -1,
    );
  const kgHeight = await padHeight();
  await common("Passet · plattan");
  await shot("plattan-kg");
  await page
    .locator('.number-pad .segmented [role="radio"]', { hasText: "RIR" })
    .click();
  await page.waitForSelector(".rir-track");
  await settle(page, 300);
  const rirHeight = await padHeight();
  check(
    "the pad in RIR mode is exactly as tall as in kg mode (decision 5)",
    kgHeight > 0 && rirHeight === kgHeight,
    `kg ${kgHeight}px, RIR ${rirHeight}px`,
  );
  check(
    "the RIR pad spells out RIR over the slider",
    (await page.locator(".rir-title").textContent()) ===
      "RIR = reps kvar i tanken" &&
      (await page.locator(".rir-title").isVisible()),
  );
  await common("Passet · RIR");
  await shot("plattan-rir");
  const track = page.locator(".rir-track");
  await track.focus();
  const valueText = () => track.getAttribute("aria-valuetext");
  const unset = await valueText();
  await page.keyboard.press("ArrowRight");
  const right = await valueText();
  await page.keyboard.press("Home");
  const home = await valueText();
  await page.keyboard.press("End");
  const end = await valueText();
  check(
    "the RIR slider follows ArrowRight, Home and End in aria-valuetext",
    unset === "Inte valt" &&
      right === "2 reps kvar" &&
      home === "0, max" &&
      end === "5 eller fler, lätt",
    JSON.stringify({ unset, right, home, end }),
  );
  await page.keyboard.press("Escape");
  await settle(page, 400);

  if (full) {
    // ---- A tap on a checked set: the toast, and no row moves ----
    const checked = page.locator(".set-line.is-done").first();
    const below = page.locator(".set-line").nth(1);
    const before = await below.evaluate((el) => el.getBoundingClientRect().top);
    await checked.locator('[data-pad-field="weight"], input').first().click();
    await settle(page, 300);
    const toast = await page
      .locator(".workout-toast")
      .textContent()
      .catch(() => "");
    const after = await below.evaluate((el) => el.getBoundingClientRect().top);
    check(
      "the first tap on a checked set shows the toast",
      /Setet är klart\. Kryssa ur ✓ för att ändra värdena\./.test(toast ?? ""),
      toast,
    );
    check(
      "no row moves when the toast shows",
      before === after,
      `${before} → ${after}`,
    );

    // ---- "+ Drop" after 50 adds 40 ----
    const calf = page.locator(".ex-card", { hasText: "Stående vadpress" });
    const plusDrop = calf.locator(".ex-add-drop");
    check(
      "+ Drop shows once the exercise has a drop",
      (await plusDrop.count()) === 1,
    );
    await plusDrop.click();
    await settle(page, 600);
    const drops = await calf
      .locator(".set-line.is-drop input[data-pad-field='weight']")
      .evaluateAll((els) => els.map((el) => el.value));
    check(
      '"+ Drop" adds 40 after 50',
      drops.join(",") === "50,40",
      drops.join(","),
    );
    await page.keyboard.press("Escape");
    await settle(page);

    // ---- A swipe deletes the last set at once, with no Ångra ----
    const rows = calf.locator(".set-swipe");
    const count = await rows.count();
    const target = calf
      .locator(".set-swipe")
      .filter({ hasNot: page.locator(".is-drop") })
      .nth(1);
    const box = await target.boundingBox();
    if (box) {
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + box.width - 20, y);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++)
        await page.mouse.move(box.x + box.width - 20 - i * 25, y);
      await page.mouse.up();
    }
    await settle(page, 1200);
    const left = await calf.locator(".set-swipe").count();
    const undo = await page.getByText("Ångra").count();
    check(
      "a swipe removes the set and offers no Ångra",
      left < count && undo === 0,
      `${count} → ${left} rows, ${undo} Ångra`,
    );
    await shot("svep");
  }

  // ---- B13: the fatigue row ----
  await page.evaluate(() => localStorage.removeItem("gt-ask-rir"));
  await visit(`/workout/${P1.b13}`);
  const row = page.locator(".fatigue-row");
  check(
    "the B13 fixture shows the fatigue row",
    (await row.count()) === 1 &&
      /Framsida lår har redan fått 6 hårda set i dag/.test(
        (await row.textContent()) ?? "",
      ),
    await row.textContent().catch(() => ""),
  );
  await shot("b13");
  if (full) {
    await row.getByRole("button", { name: "Sänk till 20 × 8" }).click();
    await settle(page, 700);
    const split = page.locator(".ex-card", { hasText: "Bulgarisk utfallsböj" });
    const weights = await split
      .locator("input[data-pad-field='weight']")
      .evaluateAll((els) => els.map((el) => el.value));
    const rowGone = await page.evaluate(() => {
      const el = document.querySelector(".fatigue-row");
      return !el || el.getBoundingClientRect().height === 0;
    });
    check(
      "Sänk changes the fields to 20 and the row folds to 0",
      weights.length === 3 && weights.every((w) => w === "20") && rowGone,
      JSON.stringify({ weights, rowGone }),
    );
  }

  // ---- Finishing ----
  await visit(`/workout/${P1.empty}`);
  await page.getByRole("button", { name: "Avsluta", exact: true }).click();
  await page.waitForSelector('[role="dialog"]');
  await settle(page, 400);
  check(
    'finishing with nothing checked opens "Inga set är ikryssade"',
    (await page
      .getByRole("heading", { name: "Inga set är ikryssade" })
      .count()) === 1,
  );
  await common("Passet · avsluta tomt");
  await shot("avsluta-tomt");
  await page.getByRole("button", { name: "Fortsätt passet" }).click();
  await settle(page, 500);
  const checks = page.locator(".set-check");
  const n = await checks.count();
  for (let i = 0; i < n; i++) {
    await checks.nth(i).click();
    await settle(page, 250);
  }
  await settle(page, 400);
  const ready = await page.evaluate(
    () =>
      !!document.querySelector("button.finish-ready[data-ready]") &&
      !document.querySelector("button.finish-pending"),
  );
  check("with all sets checked, Avsluta has the gradient class", ready);
  await shot("alla-klara");

  // ---- Hold a (checked) set's badge: the two other types show to its
  // right; slide onto one and let go to pick it. Letting go on the badge
  // itself closes the choice and opens nothing.
  const badgeAt = page
    .locator('.set-line .set-badge[data-tone="working"]')
    .first();
  await badgeAt.scrollIntoViewIfNeeded();
  const box = await badgeAt.boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(550);
  const pick = await page.evaluate(() =>
    [...document.querySelectorAll(".set-type-pick [data-pick-section]")].map(
      (el) => el.getAttribute("data-pick-section"),
    ),
  );
  check(
    "holding a working set's badge shows its own type, then Uppvärmning and Nedvarvning",
    JSON.stringify(pick) === JSON.stringify(["working", "warmup", "winddown"]),
    JSON.stringify(pick),
  );
  const grown = await page.evaluate(() => {
    const over = document.querySelector(".set-type-pick .is-over");
    const pick = document
      .querySelector(".set-type-pick")
      .getBoundingClientRect();
    const swipe = document
      .querySelector(".set-type-pick")
      .closest(".set-swipe");
    return {
      over: over?.getAttribute("data-pick-section"),
      unclipped: getComputedStyle(swipe).overflow === "visible",
      tall: Math.round(pick.height),
      above:
        pick.bottom <=
        document
          .querySelector(".set-type-pick")
          .closest(".set-line")
          .getBoundingClientRect().top +
          1,
    };
  });
  check(
    "the box opens above the row, the finger's column (its own type) grown, not clipped",
    grown.over === "working" && grown.unclipped && grown.above,
    JSON.stringify(grown),
  );
  await shot("typ-hall");
  await page.mouse.up();
  await settle(page, 300);
  check(
    "letting go on the badge closes the choice and opens no sheet",
    (await page.locator(".set-type-pick").count()) === 0 &&
      (await page.locator('[role="dialog"]').count()) === 0,
  );
  const id = await badgeAt.evaluate((el) =>
    el.closest("[data-set-id]").getAttribute("data-set-id"),
  );
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(550);
  const warm = await page
    .locator('.set-type-pick [data-pick-section="warmup"]')
    .boundingBox();
  await page.mouse.move(cx + 10, cy, { steps: 3 });
  // Sideways only: the finger stays on the row, under the box.
  await page.mouse.move(warm.x + warm.width / 2, cy, {
    steps: 6,
  });
  await page.mouse.up();
  await settle(page, 400);
  const tone = await page
    .locator(`[data-set-id="${id}"] .set-badge`)
    .first()
    .getAttribute("data-tone");
  check(
    "sliding sideways under Uppvärmning and letting go makes the checked set a warm-up",
    tone === "warmup",
    String(tone),
  );
  // ---- A checked set's long load ("102,5") ends clear of the "×".
  {
    await visit(`/workout/${MAIN}`);
    const row = page
      .locator(".ex-card")
      .first()
      .locator(".set-line:not(.is-done)")
      .first();
    const input = row.locator('[data-pad-field="weight"]');
    await input.click();
    for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
    await page.keyboard.type("102,5");
    await page.keyboard.press("Escape");
    await settle(page, 300);
    const id = await row.getAttribute("data-set-id");
    await row.locator(".set-check").click();
    await settle(page, 500);
    // Every checked row: the "×" midway between the load's last character
    // and the reps' first, the long 102,5 included.
    const offsets = await page.evaluate(() => {
      const ctx = document.createElement("canvas").getContext("2d");
      const text = (input) => {
        const cs = getComputedStyle(input);
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const w = ctx.measureText(input.value).width;
        const r = input.getBoundingClientRect();
        const l =
          r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
        const rr =
          r.right -
          parseFloat(cs.borderRightWidth) -
          parseFloat(cs.paddingRight);
        const m = (l + rr) / 2;
        return { left: m - w / 2, right: m + w / 2, fits: w <= rr - l + 0.5 };
      };
      return [...document.querySelectorAll(".set-line.is-done")]
        .map((row) => {
          const load = row.querySelector(".set-load:not(.has-suffix) input");
          const reps = row.querySelector(".set-count:not(.is-timed) input");
          const mark = row.querySelector(".set-count > .set-times");
          if (!load || !reps || !mark) return null;
          const a = text(load);
          const b = text(reps);
          const t = mark.getBoundingClientRect();
          return {
            value: load.value,
            fits: a.fits,
            off:
              Math.round((t.left + t.width / 2 - (a.right + b.left) / 2) * 10) /
              10,
          };
        })
        .filter(Boolean);
    });
    check(
      "every checked row's × sits midway between load and reps (102,5 too)",
      offsets.some((o) => o.value === "102,5") &&
        offsets.every((o) => o.fits && Math.abs(o.off) <= 1.5),
      JSON.stringify(offsets),
    );
    await shot("long-load");

    // ---- Skapa övning in the workout: equipment, icon and Avancerat ----
    await page.getByRole("button", { name: "Lägg till övning" }).last().click();
    await page.waitForSelector(".picker-dialog");
    await page
      .locator('.picker-dialog input[type="search"]')
      .fill("Bicepscurl kabel");
    await page.locator(".picker-create").first().click();
    await page.locator(".equipment-chip", { hasText: "Kabel" }).click();
    check(
      "Skapa övning offers the seven equipment chips and the icon choice",
      (await page.locator(".picker-create-form .equipment-chip").count()) ===
        7 &&
        (await page
          .locator(".picker-create-form [role='radio']", {
            hasText: "Muskler",
          })
          .count()) === 1,
    );
    await page.locator(".picker-advanced-toggle").click();
    await page
      .getByRole("radiogroup", { name: "Armar" })
      .getByRole("radio", { name: "Mycket" })
      .click();
    await page.locator(".picker-advanced textarea").fill("Rak stång");
    await settle(page, 300);
    await common("Passet · Skapa övning");
    await shot("create-exercise");
    await page.getByRole("button", { name: "Skapa och lägg till" }).click();
    await settle(page, 600);
    const created = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open("gain-train-v2", 1);
          open.onsuccess = () => {
            const all = open.result
              .transaction("accounts")
              .objectStore("accounts")
              .getAll();
            all.onsuccess = () =>
              resolve(
                Object.values(all.result[0].records)
                  .filter(
                    (r) =>
                      r.kind === "exercise" &&
                      r.payload.name === "Bicepscurl kabel",
                  )
                  .map((r) => r.payload),
              );
          };
        }),
    );
    const made = created[0];
    check(
      "the exercise made in the workout keeps its equipment, muscles, category and note, and is added",
      created.length === 1 &&
        made.equipment === "cable" &&
        made.icon === "cable" &&
        made.category === "Arms" &&
        Object.keys(made.muscles ?? {}).length > 0 &&
        made.note === "Rak stång" &&
        (await page
          .locator(".ex-card", { hasText: "Bicepscurl kabel" })
          .count()) === 1,
      JSON.stringify(made),
    );
  }
  // End where the common checks run once more: the workout screen.
};
