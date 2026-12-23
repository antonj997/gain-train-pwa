// P6 Sport's own checks (v6 plan, Task 6.8; spec §D13, §S). The harness has
// already run the common checks on the five pages and runs them again on
// what this module leaves on screen (Framsteg). The fixture (fixture-p6.cjs)
// leaves this week's Monday planned without a workout and today free.
//
// - Logging from Train: Logga pass shows Pass (Starta ett pass nu, Ett
//   tidigare pass) and switches to Sport → Alpin skidåkning → Tid 1:30:00 →
//   Spara. Train's week strip then shows today done, Kalender lists "Alpin
//   skidåkning" with "1 h 30 min", Framsteg's volume numbers are unchanged
//   and the week map's note "Sport syns på kartan men räknas inte som set."
//   shows.
// - Logging from a planned day: Monday's day sheet → "Gjorde annan
//   aktivitet" → Vandring → save. Monday is done, its sheet says "Annan
//   träning: Vandring" and plan status counts the week "2 av 2".
// - Your own sport: "Ny sport" opens the editor in sport mode ("Fält",
//   "Ikon", the muscle note); saving it opens its log form.
// - Library: the Sport chip lists the sports only; `/library?new=routine`
//   opens a new routine.
// - Finishing a running workout that holds one sport shows the reward.
// - Kalender: a day with two workouts shows a mark in its 12 px square, no
//   number.
const PLAN = "/library/plan/00000000-0000-4000-8000-000000000001";

/** The page's text (or a part's), spaces folded. */
const text = (page, selector = "body") =>
  page.evaluate(
    (s) =>
      [...document.querySelectorAll(s)]
        .map((el) => el.textContent)
        .join(" ")
        .replace(/\s+/g, " "),
    selector,
  );

/** The open dialog (the topmost when sheets stack). */
const dialog = (page) => page.locator('[role="dialog"]').last();

/** Types a value into the labelled field of the open dialog. */
async function fill(page, label, value) {
  const field = dialog(page).getByLabel(label, { exact: true });
  await field.click();
  await field.fill("");
  await field.type(value);
}

/** Opens the sport row in the open "Logga sport" sheet and logs a time. */
async function logSport(page, sport, time, distance) {
  await dialog(page).getByRole("button", { name: sport }).first().click();
  await page.waitForTimeout(300);
  await fill(page, "Tid", time);
  if (distance) await fill(page, "Distans (km)", distance);
  await dialog(page)
    .getByRole("button", { name: "Spara", exact: true })
    .click();
  await page.waitForTimeout(600);
}

/** Framsteg's volume numbers, group by group. */
const volumeNumbers = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".vol-card .vol-row")].map((row) =>
      row.textContent.replace(/\s+/g, " ").trim(),
    ),
  );

module.exports = async ({ page, check, shot, visit, common }) => {
  // ---- Kalender: two workouts on 12 November, a mark in the 12 px square.
  await visit("/history");
  const mark = await page.evaluate(() => {
    const day = document.querySelector(
      '.calendar-heatmap .heatmap-day[data-date="2026-11-12"]',
    );
    const el = day?.querySelector(".day-count");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      mark: el.classList.contains("is-mark"),
      text: el.textContent,
      w: Math.round(r.width),
      h: Math.round(r.height),
    };
  });
  check(
    "Kalender: two workouts on a day show a mark in the 12 px square, no number",
    mark && mark.mark && mark.text === "" && mark.w === 3 && mark.h === 3,
    JSON.stringify(mark),
  );

  // ---- Framsteg before: no sport this week, so no note.
  await visit("/progress");
  const before = await volumeNumbers(page);
  check(
    "Framsteg: no sport note before a sport is logged",
    !(await text(page, "main")).includes("Sport syns på kartan"),
  );

  // ---- Träna → Logga pass → Sport → Alpin skidåkning → 1:30:00 → Spara.
  await visit("/");
  await page.getByRole("button", { name: "Logga pass", exact: true }).click();
  await dialog(page).waitFor();
  await page.waitForTimeout(400);
  const passMode = await text(page, '[role="dialog"]');
  check(
    "Logga pass: opens on Pass with Starta ett pass nu and Ett tidigare pass, and a Träningspass | Annan aktivitet switch",
    /Logga pass/.test(passMode) &&
      /Starta ett pass nu/.test(passMode) &&
      /Ett tidigare pass/.test(passMode) &&
      (await dialog(page)
        .getByRole("radio", { name: "Träningspass" })
        .getAttribute("aria-checked")) === "true",
    passMode.slice(0, 200),
  );
  await common("Logga pass");
  await shot("p6-logga-pass");
  await dialog(page).getByRole("radio", { name: "Annan aktivitet" }).click();
  await page.waitForTimeout(300);
  const chooser = await text(page, '[role="dialog"]');
  check(
    "Logga pass · Sport: the sheet shows I dag, Sök sport, Senast with Golf, Alla sporter and Ny sport",
    /Logga pass/.test(chooser) &&
      /I dag/.test(chooser) &&
      /Senast\s*Golf/.test(chooser) &&
      /Alla sporter/.test(chooser) &&
      /Ny sport/.test(chooser) &&
      (await dialog(page).getByPlaceholder("Sök sport").count()) === 1,
    chooser.slice(0, 200),
  );
  await common("Logga sport");
  await shot("p6-logga-sport");
  await dialog(page)
    .getByRole("button", { name: /Alpin skidåkning/ })
    .first()
    .click();
  await page.waitForTimeout(300);
  const form = await text(page, '[role="dialog"]');
  const disabled = await dialog(page)
    .getByRole("button", { name: "Spara", exact: true })
    .isDisabled();
  check(
    "Logga sport: Alpin skidåkning asks for Tid only, says what it trains, and waits for a time",
    /Tid/.test(form) &&
      !/Distans/.test(form) &&
      /Tränar ben, säte, bål/.test(form) &&
      /Fyll i tiden/.test(form) &&
      disabled,
    form.slice(0, 240),
  );
  const footer = await dialog(page)
    .locator(".sport-log .sheet-footer")
    .evaluate((el) => {
      const css = getComputedStyle(el);
      return `${css.position} ${css.backgroundColor}`;
    });
  check(
    "Logga sport: Spara follows the form, not a sticky footer with a background",
    /^static rgba\(0, 0, 0, 0\)$/.test(footer),
    footer,
  );
  await common("Logga sport · Alpin skidåkning");
  await shot("p6-alpin");
  await fill(page, "Tid", "13000");
  await dialog(page)
    .getByRole("button", { name: "Spara", exact: true })
    .click();
  await page.waitForTimeout(700);
  const message = await text(page, ".page-message, [role='status']");
  check(
    "Träna: the message says Alpin skidåkning sparad i Kalender, with Ångra",
    /Alpin skidåkning sparad i Kalender/.test(message) &&
      (await page.getByRole("button", { name: /Ångra/ }).count()) > 0,
    message.slice(0, 200),
  );
  const today = await page.evaluate(
    () =>
      document.querySelector('.week-days [data-date="2026-11-19"] .day-cell')
        ?.className ?? "",
  );
  check(
    "Träna: the week strip shows today done",
    /is-trained/.test(today),
    today,
  );
  await shot("p6-trana-after");

  // ---- Kalender lists it as a trained day.
  await visit("/history");
  const list = await text(page, "main");
  check(
    "Kalender: the list shows Alpin skidåkning with 1 h 30 min",
    /Alpin skidåkning/.test(list) && /1 h 30 min/.test(list),
    list.slice(0, 300),
  );
  await shot("p6-kalender");

  // ---- The logged sport's details and editor: its own values, no sets.
  await page
    .getByRole("button", { name: /Alpin skidåkning/ })
    .first()
    .click();
  await dialog(page).waitFor();
  await page.waitForTimeout(400);
  const details = await text(page, '[role="dialog"]');
  check(
    "Kalender · Alpin skidåkning: tiles show Tid 1 h 30 min, no Set, Volym or Upprepa",
    /Tid\s*1 h 30 min/.test(details) &&
      !/Volym/.test(details) &&
      !/Upprepa/.test(details) &&
      !/\b1 set\b/.test(details),
    details.slice(0, 300),
  );
  await shot("p6-sport-details");
  await dialog(page).getByRole("link", { name: "Redigera" }).click();
  await page.waitForTimeout(600);
  const editPage = await text(page, "main");
  check(
    "Redigera Alpin skidåkning: the sport form with Tid, no sets",
    /Redigera Alpin skidåkning/.test(editPage) &&
      /Tid/.test(editPage) &&
      !/Lägg till set/.test(editPage) &&
      !/Lägg till övning/.test(editPage),
    editPage.slice(0, 300),
  );
  await common("Redigera Alpin skidåkning");
  await shot("p6-sport-edit");
  const time = page.getByLabel("Tid", { exact: true });
  await time.click();
  await time.fill("");
  await time.type("20000");
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await page.waitForTimeout(700);
  await visit("/history");
  const edited = await text(page, "main");
  check(
    "Kalender: the edited sport reads 2 h",
    /Alpin skidåkning\s*I dag · 2 h(?! \d+ min)/.test(edited),
    edited.slice(
      Math.max(0, edited.indexOf("Alpin") - 40),
      edited.indexOf("Alpin") + 80,
    ),
  );

  // ---- Framsteg: the same numbers, and the note under Veckans karta.
  await visit("/progress");
  const after = await volumeNumbers(page);
  check(
    "Framsteg: the volume numbers are unchanged by the sport",
    before.length > 0 && JSON.stringify(before) === JSON.stringify(after),
    JSON.stringify({ before, after }),
  );
  const note = await page.evaluate(() => {
    const row = document.querySelector(".vol-card .vol-map-row");
    const next = row?.nextElementSibling;
    return next?.classList.contains("vol-sport-note") ? next.textContent : "";
  });
  check(
    "Framsteg: under Veckans karta, Sport syns på kartan men räknas inte som set.",
    note === "Sport syns på kartan men räknas inte som set.",
    note,
  );
  await shot("p6-framsteg");

  // ---- A planned day: Monday's day sheet → Gjorde annan aktivitet.
  await visit("/");
  await page.locator('.week-days [data-date="2026-11-16"] .day-cell').click();
  await dialog(page).waitFor();
  await page.waitForTimeout(400);
  await dialog(page)
    .getByRole("button", { name: "Gjorde annan aktivitet" })
    .click();
  await page.waitForTimeout(500);
  const chip = await text(page, '[role="dialog"] .sport-date-chip');
  check(
    "the planned day opens Logga sport on Monday",
    /mån 16 nov/.test(chip),
    chip,
  );
  await logSport(page, /Vandring/, "20000", "12");
  const monday = await page.evaluate(
    () =>
      document.querySelector('.week-days [data-date="2026-11-16"] .day-cell')
        ?.className ?? "",
  );
  check("Träna: Monday is done", /is-trained/.test(monday), monday);
  await page.locator('.week-days [data-date="2026-11-16"] .day-cell').click();
  await dialog(page).waitFor();
  await page.waitForTimeout(400);
  const other = await text(page, '[role="dialog"]');
  check(
    "the day sheet says Annan träning: Vandring",
    /Annan träning: Vandring/.test(other),
    other.slice(0, 200),
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // ---- Plan status: this week is fulfilled (Monday by the sport).
  await visit(PLAN);
  const status = await text(page, ".plan-adherence-line");
  check(
    "Plan status: the week counts both planned days, den här veckan 2 av 2",
    /den här veckan 2 av 2/.test(status),
    status,
  );
  const planNote = await text(page, ".plan-volume .vol-sport-note");
  check(
    "Plan status: the volume card has the sport note",
    /Sport syns på kartan men räknas inte som set\./.test(planNote),
    planNote,
  );
  await shot("p6-plan-status");

  // ---- Your own sport: the editor in sport mode.
  await visit("/");
  await page.getByRole("button", { name: "Logga pass", exact: true }).click();
  await dialog(page).waitFor();
  await page.waitForTimeout(300);
  await dialog(page).getByRole("radio", { name: "Annan aktivitet" }).click();
  await page.waitForTimeout(300);
  await dialog(page).getByRole("button", { name: "Ny sport" }).click();
  await page.waitForTimeout(500);
  const editor = await text(page, '[role="dialog"]:last-of-type');
  const editorText = await dialog(page).textContent();
  check(
    "Ny sport: the editor shows Fält with Tid, Ikon Sport | Hjärta, the muscle note and Spara sport",
    /Ny sport/.test(editorText) &&
      /Fält/.test(editorText) &&
      /Tid/.test(editorText) &&
      /Distans/.test(editorText) &&
      /Ikon/.test(editorText) &&
      /Hjärta/.test(editorText) &&
      /Syns på kartan men räknas inte som set\./.test(editorText) &&
      /Spara sport/.test(editorText) &&
      !/Utrustning/.test(editorText),
    (editorText || editor).replace(/\s+/g, " ").slice(0, 300),
  );
  await common("Ny sport");
  await shot("p6-ny-sport");
  await dialog(page).getByPlaceholder("t.ex. Beachvolley").fill("Beachvolley");
  await dialog(page)
    .getByRole("button", { name: "Distans", exact: true })
    .click();
  await dialog(page).getByRole("button", { name: "Spara sport" }).click();
  await page.waitForTimeout(800);
  const own = await text(page, '[role="dialog"]');
  check(
    "Ny sport: saving opens Beachvolley's log form with Tid and Distans",
    /Beachvolley/.test(own) && /Tid/.test(own) && /Distans \(km\)/.test(own),
    own.slice(0, 200),
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // ---- Library: the Sport chip lists sports only.
  await visit("/library?tab=exercises");
  await page.getByRole("button", { name: "Sport", exact: true }).click();
  await page.waitForTimeout(500);
  const sports = await text(page, "main");
  check(
    "Bibliotek: the Sport chip lists the sports, your own too, and no lifts",
    /Alpin skidåkning/.test(sports) &&
      /Yoga/.test(sports) &&
      /Beachvolley/.test(sports) &&
      !/Knäböj/.test(sports) &&
      !/Löpband|Treadmill/.test(sports),
    sports.slice(0, 300),
  );
  await shot("p6-bibliotek-sport");

  // ---- `/library?new=routine` opens a new routine.
  await visit("/library?new=routine");
  await page.waitForTimeout(500);
  const routine = await page.evaluate(() => ({
    dialog: document.querySelector('[role="dialog"]')?.textContent ?? "",
    search: location.search,
  }));
  check(
    "Bibliotek: ?new=routine opens a new routine",
    /Skapa rutin/.test(routine.dialog) && routine.search === "",
    JSON.stringify({ ...routine, dialog: routine.dialog.slice(0, 80) }),
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // ---- A running workout with one checked sport, finished: the reward
  // shows, and the page under it does not turn into the sport form.
  const running = "00000000-0000-4000-8000-000000009100";
  await page.evaluate(
    (id) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("gain-train-v2");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("accounts", "readwrite");
          const store = tx.objectStore("accounts");
          const read = store.get("phone");
          read.onsuccess = () => {
            read.result.records[id] = {
              id,
              kind: "workout",
              revision: 0,
              localVersion: 1,
              dirty: true,
              deleted: false,
              payload: {
                schemaVersion: 2,
                name: "",
                date: new Date().toLocaleDateString("sv-SE"),
                duration: null,
                startedAt: Date.now() - 3_600_000,
                createdAt: Date.now() - 3_600_000,
                status: "draft",
                exercises: [
                  {
                    id: "00000000-0000-4000-8000-000000009101",
                    exerciseId: "builtin:padel",
                    name: "Padel",
                    sets: [
                      {
                        id: "00000000-0000-4000-8000-000000009102",
                        reps: null,
                        weight: null,
                        load: "weight",
                        measure: "cardio",
                        section: "working",
                        done: true,
                        durationSec: 3600,
                      },
                    ],
                  },
                ],
              },
            };
            store.put(read.result, "phone");
          };
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    running,
  );
  await visit(`/workout/${running}`);
  await page.getByRole("button", { name: "Avsluta", exact: true }).click();
  await page.waitForTimeout(400);
  await dialog(page).getByRole("button", { name: "Spara passet" }).click();
  await page.waitForTimeout(1200);
  const reward = await text(page, '[role="dialog"]');
  check(
    "Passet: finishing a workout with one sport shows the reward",
    /Passet sparat/.test(reward) &&
      !/Redigera Padel/.test(await text(page, "main")),
    reward.slice(0, 200),
  );

  // End on Framsteg for the harness's last common checks.
  await visit("/progress");
};
