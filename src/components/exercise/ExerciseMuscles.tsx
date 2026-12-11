import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { ExerciseMuscles as Muscles, Muscle } from "@/data/muscles";
import { helpingMuscles, mainMuscles } from "@/data/exercise-muscles";
import MapLegend from "@/components/muscles/MapLegend";
import MuscleMap from "@/components/muscles/MuscleMap";
import Sheet from "@/components/ui/Sheet";
import { useMapFigure } from "@/hooks/useMapFigure";
import { muscleLabel } from "@/lib/catalogue-labels";
import { exerciseMapFills } from "@/lib/muscle-figure";
import { useT } from "@/i18n/useT";

function MuscleList({
  id,
  title,
  muscles,
  level,
}: {
  id: string;
  title: string;
  muscles: readonly Muscle[];
  level: "main" | "help";
}) {
  return (
    <div className="muscle-group">
      <h3 id={id}>{title}</h3>
      <ul className="muscle-names" aria-labelledby={id}>
        {muscles.map((muscle) => (
          <li key={muscle}>
            <span className={"muscle-dot is-" + level} aria-hidden="true" />
            {muscleLabel(muscle)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * An exercise's muscles in full: the large map with its key, and the main
 * and helping muscles listed. `idPrefix` keeps the list headings' ids apart
 * when two show at once.
 */
export function MuscleDetail({
  muscles,
  idPrefix,
}: {
  muscles: Muscles;
  idPrefix: string;
}) {
  const { t } = useT();
  const [figure] = useMapFigure();
  const { fills, rank } = useMemo(() => exerciseMapFills(muscles), [muscles]);
  const main = mainMuscles(muscles);
  const helping = helpingMuscles(muscles);
  const helpText = names(helping);
  return (
    <>
      <div className="muscle-map">
        <MuscleMap
          fills={fills}
          rank={rank}
          figure={figure}
          title={[
            main.length ? `${t("muscles.main")}: ${names(main)}` : "",
            helping.length ? `${t("muscles.helping")}: ${helpText}` : "",
          ]
            .filter(Boolean)
            .join("; ")}
        />
        <MapLegend
          items={[
            {
              key: "main",
              colour: "var(--gt-map-main)",
              label: t("muscle.legendMain"),
            },
            {
              key: "help",
              colour: "var(--gt-map-help)",
              label: t("muscle.legendHelp"),
            },
            {
              key: "off",
              colour: "var(--gt-map-off)",
              label: t("muscle.legendOff"),
            },
          ]}
        />
      </div>
      <div className="muscle-groups">
        {main.length > 0 && (
          <MuscleList
            id={`${idPrefix}-main`}
            title={t("muscles.main")}
            muscles={main}
            level="main"
          />
        )}
        {helping.length > 0 && (
          <MuscleList
            id={`${idPrefix}-help`}
            title={t("muscles.helping")}
            muscles={helping}
            level="help"
          />
        )}
      </div>
    </>
  );
}

/** "Övre bröst, främre axel, triceps": the first name as it is, the rest lower-cased. */
const names = (list: readonly Muscle[]) =>
  list
    .map((m, i) => (i ? muscleLabel(m).toLocaleLowerCase() : muscleLabel(m)))
    .join(", ");

/**
 * The exercise page's muscles (v6 D2): a compact row with a 132px map, the
 * main muscles with a red dot and the helping ones with a pink dot, and
 * "Visa kartan", which opens the map large in a sheet with its key and the
 * muscles listed as main and helping. Your own exercise without muscles
 * offers to choose them.
 */
export default function ExerciseMuscles({
  muscles,
  name,
  editPath,
}: {
  muscles: Muscles;
  /** The exercise's name, under the sheet's title. */
  name: string;
  /** Your own exercise's editor, where its muscles are chosen. */
  editPath?: string;
}) {
  const { t } = useT();
  const [figure] = useMapFigure();
  const [open, setOpen] = useState(false);
  const { fills, rank } = useMemo(() => exerciseMapFills(muscles), [muscles]);
  const main = mainMuscles(muscles);
  const helping = helpingMuscles(muscles);
  if (!main.length && !helping.length)
    return editPath ? (
      <section className="card muscle-empty">
        <p className="row-sub">{t("muscles.noneChosen")}</p>
        <Link className="text-link" to={editPath}>
          {t("muscles.choose")}
        </Link>
      </section>
    ) : null;
  const helpText = names(helping);
  return (
    <>
      <button
        type="button"
        className="card exercise-map-row"
        aria-haspopup="dialog"
        aria-label={t("overview.mapOpen")}
        onClick={() => setOpen(true)}
      >
        <span className="muscle-map is-compact" aria-hidden="true">
          <MuscleMap fills={fills} rank={rank} figure={figure} />
        </span>
        <span className="exercise-map-text">
          {main.length > 0 && (
            <span className="exercise-map-line is-main">
              <span className="muscle-dot is-main" aria-hidden="true" />
              {names(main)}
            </span>
          )}
          {helping.length > 0 && (
            <span className="exercise-map-line">
              <span className="muscle-dot is-help" aria-hidden="true" />
              {helpText}
            </span>
          )}
          <span className="exercise-map-link">{t("overview.mapShow")}</span>
        </span>
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t("muscles.title")}
        description={name}
      >
        <MuscleDetail muscles={muscles} idPrefix="exercise-muscles" />
      </Sheet>
    </>
  );
}
