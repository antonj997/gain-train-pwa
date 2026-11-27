// Texts the volume card and the week maps share (v6 D1, F1, F3).
import { MUSCLES } from "@/data/muscles";
import { WEEK_HEAT, type MuscleSets } from "@/data/muscle-map";
import { muscleLabel } from "@/lib/catalogue-labels";
import { weekdayIndex, weekdayNames } from "@/lib/dates";
import { formatDecimal, t } from "@/i18n";

/** The heat steps' labels (v6 F1): 0, under 5, 5–9,5, 10–14,5, 15–19,5, 20+. */
export function heatLegendItems() {
  return [
    { key: "0", colour: "var(--gt-map-off)", label: "0" },
    ...WEEK_HEAT.map((from, index) => {
      const next = WEEK_HEAT[index + 1];
      return {
        key: String(index + 1),
        colour: `var(--gt-heat-${index + 1})`,
        label:
          index === 0
            ? t("muscle.heatUnder", { sets: next })
            : next === undefined
              ? `${from}+`
              : `${from}–${formatDecimal(next - 0.5)}`,
      };
    }),
  ];
}

/** The spoken text of a week map: each trained muscle and its sets. */
export function weekMapTitle(sets: MuscleSets) {
  const trained = MUSCLES.filter((m) => sets[m])
    .map((m) => `${muscleLabel(m)} ${formatDecimal(sets[m]!)}`)
    .join(", ");
  return t("muscle.mapTitle", { muscles: trained || t("muscle.mapNone") });
}

/** "mån–tor": Monday to today, in the app's language. */
export function weekdaysText(today: string) {
  // Three letters, as the mockup writes them ("tor", not "tors").
  const names = weekdayNames("short").map((n) =>
    n.replace(/\.$/, "").slice(0, 3),
  );
  const index = weekdayIndex(today);
  return index === 0 ? names[0] : `${names[0]}–${names[index]}`;
}
