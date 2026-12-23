import { useMemo, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { RecordDoc } from "@/data/model";
import type { ExerciseSession } from "@/data/exercise-records";
import {
  axisLabel,
  chartSeries,
  currentStrength,
  defaultMetric,
  nextTarget,
  pointCaption,
  targetText,
  type Metric,
  type Overview,
  type OverviewKind,
  type SessionSummary,
} from "@/data/exercise-overview";
import { localizedDate } from "@/lib/dates";
import { compareSessions, sessionBox } from "@/lib/session-compare";
import {
  formatWeight,
  getWeightUnit,
  fromUnit,
  type WeightUnit,
} from "@/lib/units";
import { t, type MessageKey } from "@/i18n";
import TrendChart from "./TrendChart";

type Props = {
  exerciseId: string;
  name: string;
  overview: Overview;
  /** The exercise's sessions, newest first. */
  sessions: readonly ExerciseSession[];
  records: RecordDoc[];
  today: string;
  /** The exercise's weight unit (useWeightUnits); the default otherwise. */
  weightUnit?: WeightUnit;
  /** The exercise's weight step in kg (useExerciseSettings); 2.5 otherwise. */
  stepFor?: (exerciseId: string) => number;
  /** The compact muscle map row (ExerciseMapRow), under Senast. */
  mapRow?: ReactNode;
  /** Opens the History tab; without it there is no row to History. */
  onHistory?: () => void;
};

const shortDate = (date: string) =>
  localizedDate(date, { day: "numeric", month: "short" });
const dayDate = (date: string) =>
  localizedDate(date, { weekday: "short", day: "numeric", month: "short" });

const METRIC_LABEL: Record<Metric, MessageKey> = {
  top: "overview.metricTop",
  e1rm: "overview.estimated",
  volume: "overview.metricVolume",
  total: "overview.metricReps",
  best: "overview.metricBest",
};
const metricLabel = (metric: Metric, kind: OverviewKind) =>
  t(
    metric === "total" && kind === "reps"
      ? "overview.metricRepsPerSession"
      : metric === "total" && kind === "timed"
        ? "overview.metricTimePerSession"
        : METRIC_LABEL[metric],
  );

function SessionBox({
  session,
  head,
  unit,
  current,
}: {
  session: SessionSummary;
  head: string;
  unit: WeightUnit;
  current?: boolean;
}) {
  const box = sessionBox(session, unit);
  return (
    <div className={"compare-box" + (current ? " is-now" : "")}>
      <span className="compare-head">{head}</span>
      <strong className="compare-sets">{box.sets}</strong>
      {box.e1rm && <span className="compare-e1rm">{box.e1rm}</span>}
    </div>
  );
}

/**
 * The exercise page's Overview for a strength exercise (v6 D2): the latest
 * session against the one before as two boxes and short chips, the next
 * target, the compact map row, a small curve of the estimated 1RM, and a
 * row to History, where every session is listed.
 */
export default function ExerciseOverview({
  exerciseId,
  name,
  overview,
  records,
  today,
  weightUnit,
  stepFor,
  mapRow,
  onHistory,
}: Props) {
  const { kind, metrics } = overview;
  const unit = weightUnit ?? getWeightUnit();
  const latest = overview.sessions.at(-1)!;
  const previous = overview.sessions.at(-2) ?? null;
  const metric: Metric = metrics.includes("e1rm")
    ? "e1rm"
    : defaultMetric(kind);
  const points = useMemo(
    () => chartSeries(overview.sessions, metric, unit),
    [overview.sessions, metric, unit],
  );
  const [picked, setPicked] = useState<string | null>(null);
  const found = points.findIndex((point) => point.workoutId === picked);
  const selected = found >= 0 ? found : points.length - 1;
  const point = points[selected];
  const target = useMemo(
    () => nextTarget(records, exerciseId, latest.top.id, unit, stepFor),
    [records, exerciseId, latest.top.id, unit, stepFor],
  );
  const chips = previous ? compareSessions(latest, previous, unit).chips : [];
  // "Nuvarande 1RM": the best of the last 30 days, not the last session's.
  const current = useMemo(
    () => currentStrength(overview.sessions, today),
    [overview.sessions, today],
  );
  const currentText = current ? formatWeight(current.value, unit, 0) : null;
  const finalValue =
    metric === "e1rm" && currentText ? `≈ ${currentText}` : null;

  return (
    <div className="exercise-overview">
      <section className="card overview-card" aria-labelledby="overview-latest">
        <div className="overview-head">
          <h2 id="overview-latest">
            {t("overview.latest", { date: dayDate(latest.date) })}
          </h2>
        </div>
        <div className={"compare-boxes" + (previous ? "" : " is-single")}>
          <SessionBox
            session={latest}
            head={t("overview.now", { date: dayDate(latest.date) })}
            unit={unit}
            current
          />
          {previous && (
            <SessionBox
              session={previous}
              head={t("overview.before", { date: dayDate(previous.date) })}
              unit={unit}
            />
          )}
        </div>
        {chips.length > 0 && (
          <ul className="compare-chips" aria-label={t("overview.changes")}>
            {chips.map((chip) => (
              <li key={chip.text} className={"compare-chip is-" + chip.tone}>
                {chip.text}
              </li>
            ))}
          </ul>
        )}
        {target && (
          <p className="next-target">
            <span>{t("overview.nextTarget")}</span>
            <strong>{targetText(target.target, target.last, unit)}</strong>
          </p>
        )}
        {current && currentText && (
          <p className="overview-estimate">
            {current.stale
              ? t("overview.currentStale", {
                  value: currentText,
                  date: shortDate(current.date),
                })
              : t("overview.currentLine", { value: currentText })}
            <small>{t("overview.currentNote")}</small>
          </p>
        )}
      </section>

      {mapRow}

      {points.length > 1 && point && (
        <section
          className="card overview-card"
          aria-labelledby="overview-curve"
        >
          <div className="overview-head curve-head">
            <div>
              <h2 id="overview-curve">{metricLabel(metric, kind)}</h2>
              <span>
                {t("overview.curveSub", {
                  count: points.length,
                  date: shortDate(points[0].date),
                })}
              </span>
            </div>
            {(found >= 0 || finalValue) && point && (
              // The chosen session's own value, else "Nuvarande 1RM".
              <div className="curve-now">
                <strong className="curve-value">
                  {found >= 0
                    ? metric === "e1rm"
                      ? `≈ ${formatWeight(fromUnit(point.value, unit), unit, 0)}`
                      : axisLabel(point.value, kind, metric, { unit })
                    : finalValue}
                </strong>
                <span>
                  {found >= 0 ? shortDate(point.date) : t("overview.curveNow")}
                </span>
              </div>
            )}
          </div>
          <TrendChart
            points={points}
            kind={kind}
            metric={metric}
            unit={unit}
            selected={selected}
            onSelect={(index) => setPicked(points[index].workoutId)}
            label={t("overview.chartLabel", {
              name,
              metric: metricLabel(metric, kind).toLocaleLowerCase(),
              count: points.length,
            })}
          />
          {metric === "e1rm" && (
            <p className="trend-key" aria-hidden="true">
              <span>
                <span className="trend-key-line" />
                {t("overview.keyCurrent")}
              </span>
              <span>
                <span className="trend-key-dot" />
                {t("overview.keySession")}
              </span>
            </p>
          )}
          <p className="trend-caption" aria-live="polite">
            <strong>{shortDate(point.date)}</strong> ·{" "}
            {pointCaption(point, kind, metric, unit)}
            {metric === "e1rm" &&
              point.trend !== null &&
              ` · ${t("overview.captionCurrent", {
                value: formatWeight(fromUnit(point.trend, unit), unit, 0),
              })}`}
          </p>
        </section>
      )}

      {onHistory && (
        <button type="button" className="history-link-row" onClick={onHistory}>
          <span>
            {t("overview.allInHistory", { name: name.toLocaleLowerCase() })}
          </span>
          <span className="history-link-end">
            {t("overview.history")}
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  );
}
