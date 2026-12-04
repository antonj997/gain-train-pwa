import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createElement, type ElementType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setCurrentLanguage as setEsmLanguage, t } from "../src/i18n/index.ts";
import type { RecordDoc, Workout } from "../src/data/model.ts";
import { catalogueById } from "../src/data/catalogue.ts";
import { musclesLookup } from "../src/data/exercise-muscles.ts";
import { defaultCardioFields } from "../src/lib/cardio.ts";
import {
  recentSports,
  sportEntries,
  sportFieldsLine,
  sportTrainsLine,
  sportWorkout,
} from "../src/data/sport.ts";
import { canSaveSport, sportDateLabel } from "../src/lib/sport-form.ts";
import { saveSport } from "../src/hooks/useLogSport.ts";
import { loadModule } from "./helpers/render";

// The loaded components reach the i18n module through require, a copy of
// its own; both copies switch language.
const cjs = createRequire(import.meta.url)("../src/i18n/index.ts") as {
  setCurrentLanguage: typeof setEsmLanguage;
};
const inSwedish = async (check: () => void | Promise<void>) => {
  setEsmLanguage("sv");
  cjs.setCurrentLanguage("sv");
  try {
    await check();
  } finally {
    setEsmLanguage("en");
    cjs.setCurrentLanguage("en");
  }
};
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

const record = (id: string, payload: Workout): RecordDoc =>
  ({
    id,
    kind: "workout",
    revision: 1,
    localVersion: 1,
    dirty: false,
    deleted: false,
    payload,
  }) as RecordDoc;
const sport = (exerciseId: string, date: string, completedAt = 0) =>
  sportWorkout({
    exerciseId,
    name: exerciseId,
    date,
    values: { durationSec: 3600 },
    now: completedAt,
  });

test("recentSports: the sports logged, latest workout first, each once", () => {
  const records = {
    a: record("a", sport("builtin:golf", "2026-11-20")),
    b: record("b", sport("builtin:padel", "2026-11-28")),
    c: record("c", sport("builtin:golf", "2026-11-25")),
    d: record("d", sport("builtin:yoga", "2026-11-28", 5)),
    e: record("e", {
      ...sport("builtin:golf", "2026-12-01"),
      exercises: [
        {
          ...sport("builtin:golf", "2026-12-01").exercises[0],
          exerciseId: "builtin:squat",
        },
      ],
    }),
  };
  assert.deepEqual(recentSports(records), [
    "builtin:yoga",
    "builtin:padel",
    "builtin:golf",
  ]);
  assert.deepEqual(recentSports(records, 1), ["builtin:yoga"]);
  assert.deepEqual(recentSports({}), []);
});

test("all sports A–Ö in Swedish, with your own", () =>
  inSwedish(() => {
    const own = {
      beach: {
        id: "beach",
        kind: "exercise",
        revision: 1,
        localVersion: 1,
        dirty: false,
        deleted: false,
        payload: {
          name: "Beachvolley",
          category: "Sport",
          measure: "cardio",
          note: "",
          favourite: false,
        },
      },
    } as unknown as Record<string, RecordDoc>;
    const names = sportEntries(own).map((e) =>
      e.custom ? e.name : e.id.replace("builtin:", ""),
    );
    assert.equal(names.length, 13);
    assert.equal(names[0], "alpine-skiing");
    assert.equal(names[1], "badminton");
    assert.equal(names[2], "Beachvolley");
    // Yoga sorts last in Swedish (å, ä, ö come after z, and none start so).
    assert.equal(names.at(-1), "yoga");
  }));

test("lines: the fields, what it trains, the date", () =>
  inSwedish(() => {
    assert.equal(
      sportFieldsLine(
        defaultCardioFields("builtin:cross-country-skiing").fields,
      ),
      "Tid · distans",
    );
    assert.equal(
      sportFieldsLine(defaultCardioFields("builtin:alpine-skiing").fields),
      "Tid",
    );
    assert.equal(
      sportTrainsLine(musclesLookup({})("builtin:alpine-skiing")),
      "Tränar ben, säte, bål",
    );
    assert.equal(sportTrainsLine({}), null);
    assert.equal(sportDateLabel("2026-12-02", "2026-12-02"), "I dag");
    assert.equal(sportDateLabel("2026-11-27", "2026-12-02"), "fre 27 nov");
    assert.equal(t("sport.log"), "Logga sport");
  }));

const sheet = await loadModule<{
  SportChooser: ElementType;
  SportLogForm: ElementType;
}>("@/components/sport/LogSportSheet.tsx");

test("the chooser shows Senast, Alla sporter and Ny sport", () =>
  inSwedish(() => {
    const entries = sportEntries({});
    const html = renderToStaticMarkup(
      createElement(sheet.SportChooser, {
        entries,
        recent: ["builtin:golf"],
        fieldsOf: (e: { id: string }) => defaultCardioFields(e.id, "Sport"),
        onPick: () => {},
        onNew: () => {},
      }),
    );
    const plain = text(html);
    assert.match(plain, /Senast/);
    assert.match(plain, /Alla sporter/);
    assert.match(plain, /Ny sport/);
    assert.match(html, /placeholder="Sök sport"/);
    assert.match(plain, /Längdskidåkning Tid · distans/);
    assert.match(html, /data-equipment="cross-country-skiing"/);
  }));

const form = (durationSec: number | null) =>
  renderToStaticMarkup(
    createElement(sheet.SportLogForm, {
      sport: {
        id: "builtin:cross-country-skiing",
        name: catalogueById.get("builtin:cross-country-skiing")!.name,
        category: "Sport",
        custom: false,
      },
      fields: defaultCardioFields("builtin:cross-country-skiing"),
      muscles: musclesLookup({})("builtin:cross-country-skiing"),
      values: { durationSec },
      onValues: () => {},
      note: "",
      onNote: () => {},
      onSave: () => {},
      onBack: () => {},
    }),
  );

test("Längdskidåkning shows Tid and Distans; Spara waits for a time", () =>
  inSwedish(() => {
    const empty = form(null);
    const plain = text(empty);
    assert.match(plain, /Längdskidåkning/);
    assert.match(plain, /Tid/);
    assert.match(plain, /Distans \(km\)/);
    assert.doesNotMatch(plain, /Kalorier/);
    assert.match(plain, /Tränar /);
    assert.match(plain, /Syns på kartan men räknas inte som set\./);
    assert.match(plain, /Anteckning \(valfritt\)/);
    assert.match(empty, /<button[^>]*disabled=""[^>]*>Spara<\/button>/);
    assert.match(plain, /Fyll i tiden/);
    const filled = form(5400);
    assert.doesNotMatch(filled, /<button[^>]*disabled=""[^>]*>Spara<\/button>/);
    assert.doesNotMatch(text(filled), /Fyll i tiden/);
    assert.equal(canSaveSport({ durationSec: 0 }), false);
    assert.equal(canSaveSport({ durationSec: 60, distanceM: NaN }), false);
    assert.equal(canSaveSport({ durationSec: 60 }), true);
  }));

test("saving writes a finished workout on the chosen date and offers Ångra", () =>
  inSwedish(async () => {
    const saved: { id: string; kind: string; payload: Workout }[] = [];
    const deleted: string[] = [];
    const messages: { text: string; undo?: { run: () => unknown } }[] = [];
    const id = await saveSport(
      {
        records: {},
        save: async (id, kind, payload) => {
          saved.push({ id, kind, payload });
        },
        deleteRecord: async (id) => {
          deleted.push(id);
        },
        notify: {
          success: (
            text: string,
            options?: { undo?: { run: () => unknown } },
          ) => {
            messages.push({ text, undo: options?.undo });
            return 1;
          },
        },
        now: 1_800_000_000_000,
      },
      {
        sport: {
          id: "builtin:cross-country-skiing",
          name: "Cross-Country Skiing",
        },
        date: "2026-11-30",
        values: { durationSec: 3600, distanceM: 12000 },
        note: "Fint spår",
      },
    );
    assert.equal(saved.length, 1);
    const [w] = saved;
    assert.equal(w.id, id);
    assert.equal(w.kind, "workout");
    assert.equal(w.payload.status, "completed");
    assert.equal(w.payload.date, "2026-11-30");
    assert.equal(w.payload.name, "Längdskidåkning");
    assert.equal(w.payload.note, "Fint spår");
    assert.equal(w.payload.exercises[0].sets[0].distanceM, 12000);
    assert.equal(messages[0].text, "Längdskidåkning sparad i Kalender");
    await messages[0].undo!.run();
    assert.deepEqual(deleted, [id]);
  }));
