import { useMemo } from "react";
import type { Muscle } from "@/data/muscles";
import type { MuscleSets } from "@/data/muscle-map";
import { useMapFigure } from "@/hooks/useMapFigure";
import { weekMapFills } from "@/lib/muscle-figure";
import { t } from "@/i18n";
import { heatLegendItems, weekMapTitle } from "@/lib/volume-text";
import MapLegend from "./MapLegend";
import MuscleMap from "./MuscleMap";

/**
 * A week on the detailed map: each muscle in the heat step of its hard sets
 * (planned or done), with the heat legend. `trained` holds muscles trained
 * without sets (a sport, P6), shown at step 1. `compact` leaves the legend
 * out, for a small map in a row.
 */
export default function WeekHeatMap({
  sets,
  trained,
  title,
  compact = false,
  className,
}: {
  sets: MuscleSets;
  trained?: ReadonlySet<Muscle>;
  /** The spoken description; weekMapTitle(sets) by default. */
  title?: string;
  compact?: boolean;
  className?: string;
}) {
  const [figure] = useMapFigure();
  const { fills, rank } = useMemo(
    () => weekMapFills(sets, trained),
    [sets, trained],
  );
  if (compact)
    return (
      <div
        className={"muscle-map is-compact" + (className ? " " + className : "")}
      >
        <MuscleMap fills={fills} rank={rank} figure={figure} />
      </div>
    );
  return (
    <div className={"muscle-map" + (className ? " " + className : "")}>
      <MuscleMap
        fills={fills}
        rank={rank}
        figure={figure}
        title={title ?? weekMapTitle(sets)}
      />
      <MapLegend
        items={heatLegendItems()}
        shape="square"
        unit={t("muscle.heatUnit")}
      />
    </div>
  );
}
