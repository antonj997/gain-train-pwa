// The chosen day on Train: a tap on a day in the week strip makes the card
// under it about that day, and a workout started there is dated that day.
//
// - Monday 16 (planned, missed): its Tryckpass; Start opens a workout dated
//   16 November without a clock, and finishing it marks Monday done.
// - A past day with nothing planned: "Tomt pass" and the routines say the day.
// - A day ahead: "Starta i dag", and the workout is dated today.
// - A planned day still opens its sheet, from the card's menu.
const text = (page, selector) =>
  page.evaluate(
    (s) =>
      [...document.querySelectorAll(s)]
        .map((el) => el.textContent)
        .join(" ")
        .replace(/\s+/g, " "),
    selector,
  );
const dialog = (page) => page.locator('[role="dialog"]').last();

module.exports = async ({ page, check, shot, visit, common }) => {
  const day = (date) =>
    page.locator(`.week-days [data-date="${date}"] button`);
  const pick = async (date) => {
    await day(date).click();
    await page.waitForTimeout(250);
  };

  await visit("/");
  check(
    "Träna: all seven days are buttons, today chosen",
    (await page.locator(".week-days .day > button").count()) === 7 &&
      (await day("2026-11-19").getAttribute("aria-pressed")) === "true",
  );

  await pick("2026-11-17");
  const empty = await text(page, "main");
  check(
    "Tuesday: nothing planned, and the routines and Tomt pass name the day",
    /Tisdag 17 november/.test(await text(page, ".today-card")) &&
      /Dina rutiner · tis 17 nov/.test(empty) &&
      /Tomt pass · tis 17 nov/.test(empty),
    empty.slice(0, 400),
  );
  await common("Träna · Tuesday chosen");
  await shot("p7-past-empty");

  await pick("2026-11-20");
  const ahead = await text(page, ".today-card");
  check(
    "Friday, ahead: Starta i dag",
    /Fredag 20 november/.test(ahead) && /Starta i dag/.test(ahead),
    ahead,
  );
  await common("Träna · Friday chosen");
  await shot("p7-ahead");

  await pick("2026-11-19");
  await page.getByRole("button", { name: "Fler val för i dag" }).click();
  await dialog(page).waitFor();
  await page.waitForTimeout(300);
  await dialog(page)
    .getByRole("button", { name: "Flytta eller hoppa över" })
    .click();
  await page.waitForTimeout(500);
  check(
    "today's planned workout opens its day sheet from the card's menu",
    (await page.locator(".day-sheet").count()) === 1,
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  await pick("2026-11-16");
  const monday = await text(page, ".today-card");
  check(
    "Monday: its planned Tryckpass",
    /Måndag 16 november/.test(monday) && /Tryckpass/.test(monday),
    monday,
  );
  await shot("p7-past-planned");
  await page.getByRole("button", { name: "Starta pass", exact: true }).click();
  await page.waitForURL(/workout/);
  await page.waitForTimeout(600);
  const bar = await text(page, "main");
  check(
    "the workout is dated 16 nov, with no sheet over it",
    /16 nov/.test(bar) && (await page.locator('[role="dialog"]').count()) === 0,
    bar.slice(0, 200),
  );
  await shot("p7-workout");

  // Every set checked: Avsluta saves at once.
  const checks = page.locator(".set-check");
  for (let i = 0; i < (await checks.count()); i++) {
    await checks.nth(i).click();
    await page.waitForTimeout(250);
  }
  await page.getByRole("button", { name: "Avsluta", exact: true }).click();
  await page.waitForTimeout(800);
  await visit("/");
  check(
    "Träna: Monday is done, today is not",
    /is-trained/.test(await day("2026-11-16").getAttribute("class")) &&
      !/is-trained/.test(await day("2026-11-19").getAttribute("class")),
  );
  await pick("2026-11-16");
  const done = await text(page, ".today-done");
  check(
    "Monday's card says it is done, with Tryckpass",
    /Klart · Måndag 16 november/.test(done) && /Tryckpass/.test(done),
    done,
  );
  await shot("p7-done");
  // Back to today for the harness's last checks: they cannot measure the done
  // card's link, which stretches over the whole card.
  await pick("2026-11-19");
};
