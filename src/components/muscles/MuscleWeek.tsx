import { useMemo, useState } from "react";
import { MUSCLE_GROUP, VOLUME_GROUPS, type Muscle } from "@/data/muscles";
import type { MuscleSets } from "@/data/muscle-map";
import { toHalfSet } from "@/data/plan-status";
import { useMapFigure } from "@/hooks/useMapFigure";
import { categoryLabel, muscleAnatomy } from "@/lib/catalogue-labels";
import { weekMapFills } from "@/lib/muscle-figure";
import {
  groupMuscle,
  muscleStanding,
  nextMuscle,
  weakestMuscle,
  weekConclusion,
} from "@/lib/muscle-week";
import { heatLegendItems, weekMapTitle } from "@/lib/volume-text";
import { formatDecimal } from "@/i18n";
import { useT } from "@/i18n/useT";
import MapLegend from "./MapLegend";
import MuscleMap from "./MuscleMap";
import { VolumeTrack } from "./MuscleVolumeCard";

const num = (value: number) => formatDecimal(toHalfSet(value));

/**
 * The week on Framsteg: one line that says how it stands, both sides of the
 * body coloured by hard sets, and the chosen muscle's sets against 10–20. A
 * muscle is chosen on the map or with its group's button; it opens on the one
 * with the fewest sets.
 */
export default function MuscleWeek({
  done,
  plan,
  trained,
}: {
  done: MuscleSets;
  plan?: MuscleSets | null;
  /** Muscles a sport trained: on the map, never in the numbers (§D13). */
  trained?: ReadonlySet<Muscle>;
}) {
  const { t } = useT();
  const [figure] = useMapFigure();
  const [picked, setPicked] = useState<Muscle | null>(null);
  const muscle = picked ?? weakestMuscle(done);
  const { fills, rank } = useMemo(() => {
    const week = weekMapFills(done, trained);
    return {
      fills: { ...week.fills, [muscle]: "var(--gt-accent)" },
      // A shape several muscles share shows the chosen one.
      rank: { ...week.rank, [muscle]: Infinity },
    };
  }, [done, trained, muscle]);
  const sets = done[muscle] ?? 0;
  const planned = plan?.[muscle] ?? 0;
  return (
    <section className="card muscle-week" aria-labelledby="muscle-week-heading">
      <h2 id="muscle-week-heading">{weekConclusion(done)}</h2>
      <div className="muscle-map">
        <MuscleMap
          fills={fills}
          rank={rank}
          figure={figure}
          title={weekMapTitle(done)}
          onPick={(muscles) => setPicked(nextMuscle(muscles, muscle))}
        />
        <MapLegend
          items={heatLegendItems()}
          shape="square"
          unit={t("muscle.heatUnit")}
        />
      </div>
      <div
        className="facet-chips"
        role="group"
        aria-label={t("muscle.weekGroups")}
      >
        {VOLUME_GROUPS.map(({ group }) => (
          <button
            key={group}
            type="button"
            className="filter-chip"
            aria-pressed={MUSCLE_GROUP[muscle] === group}
            onClick={() => setPicked(groupMuscle(group, done))}
          >
            {categoryLabel(group)}
          </button>
        ))}
      </div>
      <div className="muscle-week-pick" role="status">
        <p className="muscle-week-name">
          <strong>{muscleAnatomy(muscle)}</strong>
          <span>{t("muscle.setsValue", { sets: num(sets) })}</span>
        </p>
        <VolumeTrack done={sets} plan={planned || null} muscles={1} />
        <p className="muscle-week-standing">
          {muscleStanding(muscle, sets)}
          {planned > 0 && " · " + t("muscle.planValue", { plan: num(planned) })}
        </p>
      </div>
      {trained?.size ? (
        <p className="vol-foot vol-sport-note">{t("sport.mapNote")}</p>
      ) : null}
    </section>
  );
}
