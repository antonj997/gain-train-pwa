import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
import { setCurrentLanguage as setEsmLanguage } from "../src/i18n/index.ts";
import { loadModule } from "./helpers/render";

const { default: MuscleVolumeCard } = await loadModule<{
  default: Parameters<typeof createElement>[0];
}>("@/components/muscles/MuscleVolumeCard.tsx");
const { weekdaysText } = await loadModule<{
  weekdaysText: (today: string) => string;
}>("@/lib/volume-text.ts");

// The loaded component reaches the i18n module through require, a copy of
// its own; both copies switch language.
const cjs = createRequire(import.meta.url)("../src/i18n/index.ts") as {
  setCurrentLanguage: typeof setEsmLanguage;
};
const inSwedish = (check: () => void) => {
  setEsmLanguage("sv");
  cjs.setCurrentLanguage("sv");
  try {
    check();
  } finally {
    setEsmLanguage("en");
    cjs.setCurrentLanguage("en");
  }
};
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

const done = { frontDelts: 8, sideDelts: 4.5, chest: 6, upperChest: 2 };
const plan = { frontDelts: 4, chest: 11 };
const render = (props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(MuscleVolumeCard, {
      done,
      plan,
      weekdaysText: "mån–tor",
      ...props,
    }),
  );

test("a group row sums its main muscles and names no muscle", () =>
  inSwedish(() => {
    const html = render();
    const body = text(html);
    assert.match(body, /Set per muskel · den här veckan/);
    assert.match(body, /mån–tor · riktmärke 10–20 per huvudmuskel/);
    assert.match(body, /Axlar/);
    assert.match(body, /12,5/);
    assert.match(body, /0 av 3 inom/);
    // Closed: no muscle names on the group rows.
    assert.doesNotMatch(body, /Främre deltamuskeln/);
    assert.doesNotMatch(body, /Främre axel/);
    // Rows are 44px buttons that fold out.
    assert.match(html, /class="vol-row" aria-expanded="false"/);
    // Core is not judged.
    assert.match(body, /Bål bedöms inte –/);
    // Back, Arms, Legs and Glutes have nothing done or planned: one row.
    assert.match(
      body,
      /4 grupper rygg, armar, ben, säte inget gjort eller planerat/,
    );
  }));

test("a group folds out one row per muscle with the anatomical name and plan", () =>
  inSwedish(() => {
    const html = render({ defaultOpen: ["Shoulders", "Chest"] });
    const body = text(html);
    assert.match(body, /Främre deltamuskeln 8 plan 4/);
    assert.match(body, /Mellersta deltamuskeln 4,5 plan 0/);
    assert.match(body, /Bakre deltamuskeln 0 plan 0/);
    // Minor muscles are grey with the note.
    assert.match(
      html,
      /class="vol-muscle is-minor"[^>]*><span class="vol-name"[^>]*>Stora bröstmuskelns övre del/,
    );
    assert.match(body, /Grått namn: syns på kartan, bedöms inte mot 10–20\./);
  }));

test("every muscle the map draws appears in exactly one fold-out", () =>
  inSwedish(() => {
    const html = render({
      defaultOpen: [
        "Chest",
        "Back",
        "Shoulders",
        "Arms",
        "Legs",
        "Glutes",
        "Core",
        "collapsed",
      ],
    });
    assert.equal(html.match(/class="vol-muscle( is-minor)?"/g)?.length, 24);
    assert.match(text(html), /Höftböjarna \(iliopsoas\)/);
    assert.match(
      text(html),
      /Bålen syns på kartan men bedöms inte mot 10–20\./,
    );
  }));

test("without a plan there is no plan bar or plan value", () =>
  inSwedish(() => {
    const html = render({ plan: null, defaultOpen: ["Shoulders"] });
    assert.doesNotMatch(html, /vol-plan/);
    assert.doesNotMatch(text(html), /plan \d/);
    assert.doesNotMatch(html, /vol-key-plan/);
  }));

test("the week's days read Monday to today", () =>
  inSwedish(() => {
    assert.equal(weekdaysText("2026-11-19"), "mån–tor");
    assert.equal(weekdaysText("2026-11-16"), "mån");
  }));
