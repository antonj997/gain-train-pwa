// The "Logga sport" sheet's small rules (v6 §S). Pure, so they are tested
// (tests/log-sport.test.ts).
import type { SportValues } from "../data/sport";
import { today } from "../data/model";
import { localizedDate } from "./dates";
import { t } from "../i18n";

/** The fields a sport logs, in their order: time first (§D13). */
export type SportInput = "time" | "distance" | "calories" | "heartRate";

/** The values being typed, with any unfinished text per field. */
export type SportDraft = SportValues & {
  texts?: Partial<Record<SportInput, string>>;
};

/** "I dag", or "fre 27 nov" for another day. */
export const sportDateLabel = (date: string, now = today()) =>
  date === now
    ? t("common.todayCap")
    : localizedDate(date, {
        weekday: "short",
        day: "numeric",
        month: "short",
      }).replace(/\./g, "");

const finite = (value: number | null | undefined) =>
  value === null || value === undefined || Number.isFinite(value);

/** Whether the values can be saved: a time above 0 and nothing half typed. */
export const canSaveSport = (values: SportDraft) =>
  typeof values.durationSec === "number" &&
  Number.isFinite(values.durationSec) &&
  values.durationSec > 0 &&
  finite(values.distanceM) &&
  finite(values.calories) &&
  finite(values.heartRate);
