import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Info, SlidersHorizontal } from "lucide-react";
import Sheet from "@/components/ui/Sheet";
import GoalReady from "@/components/goals/GoalReady";
import { goalExerciseName, goalLiftText, goalTitle } from "@/data/goals";
import { goalTargetLabel } from "@/data/goal-targets";
import { today as todayDate, type WorkoutSet } from "@/data/model";
import type { GoalCardData } from "@/hooks/useGoals";
import { isoDate, localizedDate } from "@/lib/dates";
import { likelyRange } from "@/lib/goal-pace";
import { exercisePath } from "@/lib/routes";
import { shortSetText } from "@/lib/set-target";
import { formatWeightValue, getWeightUnit, weightTotal } from "@/lib/units";
import { formatDecimal, t } from "@/i18n";
import { useT } from "@/i18n/useT";

/** An estimate in whole units of the shown unit: "96". */
const whole = (kg: number) => String(Math.round(weightTotal(kg)));
/** A rate a week to the tenth: "1,8". */
const tenth = (kg: number) => formatDecimal(Number(weightTotal(kg).toFixed(1)));
/** "3 jan 2027" (the year when it is not this one), without the full stop Swedish dates carry. */
const shortDate = (date: string, today: string, withYear = true) =>
  localizedDate(date, {
    day: "numeric",
    month: "short",
    ...(withYear && date.slice(0, 4) !== today.slice(0, 4)
      ? { year: "numeric" }
      : {}),
  }).replace(/\./g, "");
const setText = (set: WorkoutSet) => shortSetText(set, set);

/** The target that makes the goal's own lift reach `e1rm`: Epley backwards, down to the 2.5 kg step. */
function targetFor(reps: number, estimated: boolean, e1rm: number) {
  if (estimated) return Math.round(e1rm);
  const weight = reps > 1 ? e1rm / (1 + reps / 30) : e1rm;
  return Math.floor(weight / 2.5) * 2.5;
}

/**
 * One open lift goal (v6 D4): the title and date, the bar with how far it
 * has come (and "Ambitiöst mål" over about 1 % 1RM a week), the estimated
 * 1RM as three numbers (Start, Nu, Mål) with their lifts, one line with the
 * pace against what the goal needs, and the likely level on the date as a
 * range whose working-out sits behind ⓘ. The check-in stays as before.
 */
export default function LiftGoalCard({
  card,
  onOpen,
  onSkipCheckin,
  onAdjust,
  today = todayDate(),
}: {
  card: GoalCardData;
  onOpen: () => void;
  onSkipCheckin?: (week: string) => void;
  /** Opens the goal's editor with this target (kg). */
  onAdjust?: (targetKg: number) => void;
  today?: string;
}) {
  useT();
  const [info, setInfo] = useState(false);
  const { goal, insight } = card;
  const { progress } = insight;
  const lift = insight.strength!;
  const title = goalTitle(goal);
  const unit = getWeightUnit();
  const range = likelyRange({
    start: progress.start,
    startDate: isoDate(new Date(goal.createdAt)),
    current: progress.current,
    target: progress.target,
    today,
    byDate: goal.byDate,
  });
  const percent = Math.round(progress.fraction * 100);
  const checkinDue = lift.checkin?.due ?? null;
  const lastCheckin = lift.checkin?.last ?? null;
  const exactTarget = !goal.estimated && (goal.reps ?? 1) === 1;
  const adjusted =
    range && range.rate !== null && !lift.body
      ? targetFor(goal.reps ?? 1, !!goal.estimated, range.hi)
      : null;
  const suggested =
    adjusted !== null && adjusted > 0 && adjusted !== goal.targetKg
      ? adjusted
      : null;
  const columns = [
    {
      key: "start",
      label: t("goals.start"),
      value: progress.start > 0 ? `≈ ${whole(progress.start)}` : "–",
      sub: progress.startSource ? setText(progress.startSource.set) : "",
    },
    {
      key: "now",
      label: t("goals.nowLabel"),
      value: progress.current === null ? "–" : `≈ ${whole(progress.current)}`,
      sub: progress.source ? setText(progress.source.set) : "",
    },
    {
      key: "target",
      label: t("goals.targetLabel"),
      value: exactTarget
        ? formatWeightValue(progress.target, unit)
        : whole(progress.target),
      sub: goalLiftText(goal, lift.body),
    },
  ];
  return (
    <div className="card goal-card is-lift">
      <button type="button" className="goal-head" onClick={onOpen}>
        <span className="goal-head-text">
          <strong className="goal-title">{title}</strong>
          <span className="row-sub">
            {t("goals.byLine", { date: shortDate(goal.byDate, today) })}
          </span>
        </span>
        <ChevronRight className="chev" size={20} aria-hidden="true" />
      </button>
      <div
        className="goal-bar"
        role="progressbar"
        aria-label={t("goals.progressLabel", { title })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="goal-bar-line">
        <span>{t("goals.wayPct", { p: percent })}</span>
        {range?.ambitious && <strong>{t("goals.ambitious")}</strong>}
      </p>
      {lift.ready && (
        <GoalReady
          lift={goalLiftText(goal, lift.body)}
          name={goalExerciseName(goal)}
        />
      )}
      <p className="goal-cols-label">{t("goals.e1rmUnit", { unit })}</p>
      <div className="goal-cols">
        {columns.map((column) => (
          <div key={column.key}>
            <span className="goal-col-label">{column.label}</span>
            <strong>{column.value}</strong>
            {column.sub && <small>{column.sub}</small>}
          </div>
        ))}
      </div>
      {progress.current === null && (
        <span className="row-sub">
          {lift.body && !lift.checkin
            ? t("goals.addBodyweight")
            : t("goals.noSets")}
        </span>
      )}
      {range && (
        <p className="goal-line">
          <span>
            {range.rate !== null &&
              t("goals.rateLine", { rate: tenth(range.rate), unit })}
          </span>
          <span>
            {t("goals.needLine", { need: tenth(Math.max(0, range.need)) })}
          </span>
        </p>
      )}
      {range && (
        <p className="goal-line">
          <span>
            {t("goals.likely", {
              date: shortDate(range.date, today, false),
            })}{" "}
            <strong>
              {t("goals.likelyRange", {
                lo: whole(range.lo),
                hi: whole(range.hi),
              })}
            </strong>
          </span>
          <button
            type="button"
            className="icon-btn goal-info"
            aria-label={t("goals.likelyInfo")}
            aria-haspopup="dialog"
            onClick={() => setInfo(true)}
          >
            <Info size={18} aria-hidden="true" />
          </button>
        </p>
      )}
      {checkinDue && lift.checkin && (
        <span className="goal-checkin">
          <span className="goal-checkin-text">
            <strong>
              {t("goals.checkinDue", {
                set: goalTargetLabel({
                  kind: "checkin",
                  goalId: goal.id,
                  weight: lift.checkin.load,
                  reps: null,
                  body: lift.body,
                }),
              })}
            </strong>
            <span className="row-sub">
              {t("goals.checkinHow", { name: goalExerciseName(goal) })}
            </span>
          </span>
          {onSkipCheckin && (
            <button
              type="button"
              className="goal-checkin-skip"
              aria-label={t("goals.checkinSkipLabel", { title })}
              onClick={() => onSkipCheckin(checkinDue.week)}
            >
              {t("goals.checkinSkip")}
            </button>
          )}
        </span>
      )}
      {lastCheckin && (
        <span className="row-sub">
          {t("goals.checkinLast", {
            kg: `${whole(lastCheckin.value)} ${unit}`,
            date: shortDate(lastCheckin.date, today),
          })}
        </span>
      )}
      {(onAdjust || goal.exerciseId) && (
        <div className="goal-actions">
          {onAdjust && (
            <button
              type="button"
              className="btn-secondary btn-sm"
              // With a pace that points elsewhere, the editor opens on the
              // target the pace reaches; otherwise on the goal as it is.
              onClick={() => onAdjust(suggested ?? goal.targetKg)}
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
              {t("goals.adjustButton")}
            </button>
          )}
          {goal.exerciseId && (
            <Link
              className="btn-secondary btn-sm goal-exercise-link"
              to={exercisePath(goal.exerciseId)}
            >
              {goalExerciseName(goal)}
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
      {onAdjust && suggested !== null && (
        <p className="goal-adjust-hint">
          {t("goals.adjustHint", {
            value: `${exactTarget ? formatWeightValue(suggested, unit) : whole(suggested)} ${unit}`,
          })}
        </p>
      )}
      <Sheet
        open={info}
        onClose={() => setInfo(false)}
        title={t("goals.likelyTitle")}
      >
        <p className="goal-info-text">{t("goals.likelyText")}</p>
      </Sheet>
    </div>
  );
}
