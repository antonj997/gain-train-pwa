// The number pad's plates view: the plates your gym has are chosen in the
// keys' place, the pad keeps its height, and no plate you lack is suggested.
const { uuid } = require("./fixture.cjs");

module.exports = async ({ page, check, shot, visit, common }) => {
  await visit(`/workout/${uuid(1)}`).catch(() => {});
  if (!(await page.locator(".set-line").count())) {
    await visit("/");
    await page.getByRole("link", { name: /Benpass|Fortsätt/ }).first().click();
  }
  await page.waitForSelector(".set-line");
  const row = page.locator(".set-line:not(.is-done)").first();
  await row.locator('[data-pad-field="weight"]').click();
  await page.waitForSelector(".number-pad-grid");
  await page.waitForTimeout(500);
  const size = (selector) =>
    page.evaluate((s) => {
      const box = document.querySelector(s)?.getBoundingClientRect();
      return box ? [box.width, box.height].map(Math.round).join("×") : "none";
    }, selector);
  const load = async () =>
    (await page.locator(".number-pad .bar-load-text").textContent()).trim();
  for (const digit of ["1", "0", "0"])
    await page.locator(".number-pad-key", { hasText: new RegExp(`^${digit}$`) }).click();
  const pad = await size(".number-pad");
  const key = await size(".number-pad-key");
  check("100 kg is 25 + 15 with every plate", /25 \+ 15$/.test(await load()), await load());
  await common("Passet · plattan");
  await shot("keys");

  await page.locator(".number-pad .bar-load").click();
  await page.waitForSelector(".pad-plates");
  await page.waitForTimeout(250);
  check(
    "the plates view is exactly as tall as the keys",
    (await size(".number-pad")) === pad,
    `${pad} → ${await size(".number-pad")}`,
  );
  const spill = await page.evaluate(() => {
    const box = document.querySelector(".pad-plates");
    return box.scrollHeight - box.clientHeight;
  });
  check("nothing spills out of the plates view", spill <= 0, `${spill}px`);
  await page.getByRole("button", { name: "25 kg", exact: true }).click();
  check("without 25s, 100 kg is 20 + 20", /20 \+ 20$/.test(await load()), await load());
  await common("Passet · skivor");
  await shot("plates");

  await page.keyboard.press("Escape");
  check(
    "Escape goes back to the digits, not out of the pad",
    (await page.locator(".number-pad-grid").count()) === 1,
  );
  await page.locator(".number-pad .bar-load").click();
  await page.getByRole("button", { name: "Tillbaka till siffrorna" }).click();
  check(
    "the digits are back, the same size",
    (await size(".number-pad-key")) === key && (await size(".number-pad")) === pad,
    `${key} → ${await size(".number-pad-key")}`,
  );
  await shot("keys-without-25");

  // Another field brings the digits back too.
  await page.locator(".number-pad .bar-load").click();
  await page.locator('.number-pad-head [role="radio"]', { hasText: "Reps" }).click();
  check("another field shows the digits", (await page.locator(".number-pad-grid").count()) === 1);

  // The choice is kept on the device.
  await page.reload();
  await page.waitForSelector(".set-line");
  await row.locator('[data-pad-field="weight"]').click();
  await page.waitForSelector(".number-pad-grid");
  check("the choice survives a reload", /20 \+ 20$/.test(await load()), await load());
};
