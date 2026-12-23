import { recordList } from "@/data/shared-records";
import ExerciseRow from "@/components/items/ExerciseRow";
import RecordPill from "@/components/items/RecordPill";
import { useMemo, useState } from "react";
import { ChevronRight, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { useData } from "@/contexts/useData";
import { useProfile } from "@/contexts/useProfile";
import {
  cardioProgressFor,
  exerciseStats,
  progressFor,
  recentBests,
} from "@/data/analytics";
import { rankedKindsText, rankedRecords } from "@/data/record-rank";
import { labelSet, today } from "@/data/model";
import { historyPeriod } from "@/data/summary";
import GoalStrip from "@/components/goals/GoalStrip";
import PageHeader from "@/components/PageHeader";
import KeyStats from "@/components/progress/KeyStats";
import MuscleWeek from "@/components/muscles/MuscleWeek";
import MuscleVolumeCard from "@/components/muscles/MuscleVolumeCard";
import { weekdaysText } from "@/lib/volume-text";
import { keyStats, type KeyStatsWeeks } from "@/data/key-stats";
import { musclesLookup } from "@/data/exercise-muscles";
import {
  weekDoneVolume,
  weekPlanVolume,
  weekSportMuscles,
} from "@/data/muscle-volume";
import Sparkline from "@/components/Sparkline";
import { localizedDate } from "@/lib/dates";
import { exercisePath, historyPath } from "@/lib/routes";
import { countLabel } from "@/lib/labels";
import { totalsLabel } from "@/lib/cardio";
import { useCardioFields } from "@/hooks/useCardioFields";
import { useGoals } from "@/hooks/useGoals";
import { useTrainingPreferences } from "@/hooks/useTrainingPreferences";
import { useT } from "@/i18n/useT";
import { useExerciseMenu } from "@/components/gestures/ExerciseMenu";
import { useHiddenExercises } from "@/hooks/useHiddenExercises";
import { useWeightUnits } from "@/hooks/useWeightUnits";
import { libraryExercises } from "@/lib/library";
import { exerciseDisplayName } from "@/lib/exercise-name";

/**
 * Progress: am I getting stronger. One scroll: goal rings (the full goals
 * are the /progress/goals subscreen), the week on the muscle map and its sets
 * per muscle (v6 D1),
 * Nyckeltal with the period inside the card, recent records and the
 * exercises trained in the period.
 */
export default function Progress() {
  const { state } = useData();
  // Press and hold an exercise row: its menu by the row.
  const exerciseMenu = useExerciseMenu();
  const { hidden } = useHiddenExercises();
  // Each exercise's best set reads in its own weight unit.
  const { unitFor } = useWeightUnits();
  const holdRow = (row: { id: string; name: string }, anchor: HTMLElement) =>
    exerciseMenu.open(
      // Looked up when a menu opens: the page itself does not show it.
      libraryExercises(state.records, hidden, unitFor).find(
        (e) => e.id === row.id,
      ) ?? {
        id: row.id,
        name: row.name,
        category: "Other",
        custom: false,
        favourite: false,
      },
      anchor,
    );
  const [search, setSearch] = useState("");
  const [weeks, setWeeks] = useState<KeyStatsWeeks>(4);
  const { t } = useT();
  const now = today();
  const [preferences] = useTrainingPreferences();
  const goals = useGoals(preferences.weeklyGoal, now);
  const records = recordList(state.records);
  // Recomputed only when the log changes, not while typing in the search box.
  const { bodyWeightKg } = useProfile();
  const items = useMemo(
    () => progressFor(records, bodyWeightKg),
    [records, bodyWeightKg],
  );
  const period = historyPeriod(`${weeks}w`, now);
  const cardioItems = useMemo(() => cardioProgressFor(records), [records]);
  const { fieldsFor } = useCardioFields();
  // Strength and cardio exercises share one list, most trained first. A strength
  // row shows its best set; a cardio row shows its latest time and distance.
  const rows = useMemo(() => {
    const inPeriod = ({ date }: { date: string }) =>
      date >= period.start && date <= period.end;
    return [
      ...items.map((item) => {
        const stats = exerciseStats(item);
        return {
          id: item.id,
          name: item.name,
          sessions: item.points.filter(inPeriod).length,
          best: t("progress.best", {
            set: labelSet(stats.best.set, false, unitFor(item.id)),
          }),
          // Every comparable session ever, not just the period's.
          trend: stats.comparable.map(stats.valueOf),
        };
      }),
      ...cardioItems.map((item) => {
        const latest = item.sessions.at(-1)!;
        return {
          id: item.id,
          name: item.name,
          sessions: item.sessions.filter(inPeriod).length,
          best: t("progress.latest", {
            value: totalsLabel(latest, fieldsFor(item.id).distanceUnit),
          }),
          trend: item.sessions.map((x) => x.durationSec),
        };
      }),
    ]
      .filter((row) => row.sessions > 0)
      .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));
  }, [items, cardioItems, period.start, period.end, t, fieldsFor, unitFor]);
  const prs = useMemo(() => rankedRecords(records), [records]);
  const bests = useMemo(
    () => recentBests(prs, period.start, period.end),
    [prs, period.start, period.end],
  );
  const query = search.trim().toLocaleLowerCase();
  const shown = rows.filter(
    (row) =>
      row.name.toLocaleLowerCase().includes(query) ||
      exerciseDisplayName(row.id, row.name).toLocaleLowerCase().includes(query),
  );
  const hasData = items.length > 0 || cardioItems.length > 0;
  const stats = useMemo(
    () => keyStats(records, prs, now, weeks),
    [records, prs, now, weeks],
  );
  const musclesOf = useMemo(() => musclesLookup(records), [records]);
  const volumeDone = useMemo(
    () => weekDoneVolume(records, now, musclesOf),
    [records, now, musclesOf],
  );
  const volumePlan = useMemo(
    () => weekPlanVolume(records, now, musclesOf),
    [records, now, musclesOf],
  );
  // v6 §D13: a sport this week shows on the week map, never as sets.
  const sportTrained = useMemo(
    () => weekSportMuscles(records, now, musclesOf),
    [records, now, musclesOf],
  );
  return (
    <div className="page progress-page">
      {exerciseMenu.menu}
      <PageHeader title={t("progress.title")} />
      <section aria-labelledby="goals-heading">
        <div className="section-head">
          <h2 id="goals-heading">{t("progress.goalsHeading")}</h2>
          <Link className="text-link" to="/progress/goals">
            {t("progress.allGoals")}
          </Link>
        </div>
        <GoalStrip weekly={goals.weekly} open={goals.open} />
      </section>
      {hasData && (
        <>
          <MuscleWeek
            done={volumeDone}
            plan={volumePlan}
            trained={sportTrained}
          />
          <MuscleVolumeCard
            done={volumeDone}
            plan={volumePlan}
            weekdaysText={weekdaysText(now)}
          />
          <KeyStats stats={stats} weeks={weeks} onWeeks={setWeeks} />
          {bests.length > 0 && (
            <section aria-labelledby="bests-heading">
              <div className="section-head">
                <h2 id="bests-heading">{t("progress.recentBests")}</h2>
              </div>
              <div className="record-pills">
                {bests.map((best) => {
                  const set = labelSet(
                    best.set,
                    false,
                    unitFor(best.exerciseId),
                  );
                  return (
                    <Link
                      key={best.exerciseId}
                      className="record-link"
                      to={historyPath(best.workoutId, best.set.id)}
                      aria-label={t("progress.recordOpen", {
                        name: exerciseDisplayName(best.exerciseId, best.name),
                        set,
                        kinds: rankedKindsText(best.kinds),
                        date:
                          best.date === now
                            ? t("common.todayCap")
                            : localizedDate(best.date, {
                                weekday: "short",
                                day: "numeric",
                                month: "short",
                              }),
                      })}
                    >
                      <RecordPill quiet={best.top === "e1rm"}>
                        {exerciseDisplayName(best.exerciseId, best.name)} {set}
                      </RecordPill>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
          <section aria-labelledby="exercises-heading">
            <div className="section-head">
              <h2 id="exercises-heading">{t("progress.exercises")}</h2>
              <span className="row-sub">{t("progress.mostTrained")}</span>
            </div>
            {rows.length > 0 && (
              <input
                aria-label={t("progress.find")}
                placeholder={t("progress.findPlaceholder")}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            )}
            {shown.length > 0 && (
              <div className="flat-list">
                {shown.map((row) => (
                  <ExerciseRow
                    key={row.id}
                    exerciseId={row.id}
                    title={exerciseDisplayName(row.id, row.name)}
                    meta={`${row.best} · ${countLabel(row.sessions, "session")}`}
                    end={
                      <>
                        {row.trend.length >= 2 ? (
                          <Sparkline values={row.trend} />
                        ) : (
                          // One session is no trend: the space stays, so
                          // the chevrons line up.
                          <span className="sparkline" aria-hidden="true" />
                        )}
                        <ChevronRight
                          className="chev"
                          size={20}
                          aria-hidden="true"
                        />
                      </>
                    }
                    to={exercisePath(row.id)}
                    onLongPress={(anchor) => holdRow(row, anchor)}
                  />
                ))}
              </div>
            )}
            {rows.length === 0 && (
              <div className="card col-12" role="status">
                <h3 className="card-title">{t("progress.noSessions")}</h3>
                <p className="row-sub">{t("progress.longerPeriod")}</p>
              </div>
            )}
            {rows.length > 0 && shown.length === 0 && (
              <div className="card col-12" role="status">
                <h3 className="card-title">{t("progress.noMatch")}</h3>
                <button className="btn-secondary" onClick={() => setSearch("")}>
                  {t("progress.clearSearch")}
                </button>
              </div>
            )}
          </section>
        </>
      )}
      {!hasData && (
        <div className="empty-card">
          <TrendingUp size={30} />
          <h2>{t("progress.emptyTitle")}</h2>
          <p>{t("progress.emptyText")}</p>
          <Link className="btn-primary" to="/">
            {t("progress.startWorkout")}
          </Link>
        </div>
      )}
    </div>
  );
}
