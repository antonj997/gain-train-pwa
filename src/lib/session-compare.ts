// The exercise page's comparison with last time (v6 D2, R8-10): two boxes,
// Nu and Förra, and up to three short chips for the difference ("+1 rep",
// "−2,5 kg", "1RM lika"). Tested in tests/session-compare.test.ts.
import { labelSet } from "@/data/model";
import { signedLoad, type SessionSummary } from "@/data/exercise-overview";
import { formatWeight, getWeightUnit, type WeightUnit } from "@/lib/units";
import { t } from "@/i18n";

export type CompareChip = { text: string; tone: "up" | "neutral" | "down" };

const MINUS = "−";
const sign = (value: number) => (value > 0 ? "+" : MINUS);

/** One box: "4 × 80 kg × 6" and "≈ 96 kg 1RM" (the top set; the count of working sets). */
export function sessionBox(
  session: SessionSummary,
  unit: WeightUnit = getWeightUnit(),
) {
  const shown = session.strength?.shown;
  return {
    sets: `${session.main.length} × ${labelSet(session.top, false, unit)}`,
    e1rm:
      shown === undefined
        ? ""
        : t("overview.boxE1rm", {
            value: formatWeight(Math.round(shown), unit, 0),
          }),
  };
}

/**
 * The difference between two sessions' top sets: reps, load and the
 * estimated 1RM (to the whole kg, "lika" when equal). A rep or load chip is
 * left out when equal; an up chip is in the accent, a down one muted.
 */
export function compareSessions(
  now: SessionSummary,
  before: SessionSummary,
  unit: WeightUnit = getWeightUnit(),
): { chips: CompareChip[] } {
  const chips: CompareChip[] = [];
  const timed = now.top.measure === "seconds";
  const reps = (now.top.reps ?? 0) - (before.top.reps ?? 0);
  if (reps)
    chips.push({
      text: timed
        ? t("overview.chipSeconds", { sign: sign(reps), n: Math.abs(reps) })
        : t("overview.chipReps", {
            sign: sign(reps),
            count: Math.abs(reps),
          }),
      tone: reps > 0 ? "up" : "down",
    });
  const load = signedLoad(now.top) - signedLoad(before.top);
  if (Math.abs(load) > 1e-6)
    chips.push({
      text: sign(load) + formatWeight(Math.abs(load), unit),
      tone: load > 0 ? "up" : "down",
    });
  const a = now.strength?.shown;
  const b = before.strength?.shown;
  if (a !== undefined && b !== undefined) {
    const change = Math.round(a) - Math.round(b);
    chips.push(
      change === 0
        ? { text: t("overview.chip1rmSame"), tone: "neutral" }
        : {
            text: t("overview.chip1rm", {
              change: sign(change) + formatWeight(Math.abs(change), unit, 0),
            }),
            tone: change > 0 ? "up" : "down",
          },
    );
  }
  return { chips: chips.slice(0, 3) };
}
