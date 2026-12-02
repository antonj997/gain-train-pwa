import { Link } from "react-router-dom";
import { ChevronRight, Play } from "lucide-react";
import GoalRing from "@/components/items/GoalRing";
import RoutineBadge from "@/components/items/RoutineBadge";
import { statusChip } from "@/components/goals/goal-status";
import { goalLiftText, goalTitle, type GoalItem } from "@/data/goals";
import {
  startNowText,
  type LiftStatus,
  type OtherLift,
  type PlanLift,
} from "@/data/plan-status";
import { addedLoadLabel } from "@/data/exercise-overview";
import type { GoalCardData } from "@/hooks/useGoals";
import { localizedDate } from "@/lib/dates";
import { exercisePath } from "@/lib/routes";
import { formatWeight } from "@/lib/units";
import { type MessageKey } from "@/i18n";
import { useT } from "@/i18n/useT";
import { exerciseDisplayName } from "@/lib/exercise-name";

/*
 * The cards of a plan's status page (pages/PlanStatus.tsx): progression
 * against the plan, the plan's goals and the next workout. Each gets its
 * numbers from src/data/plan-status.ts and only formats them. The volume
 * card is PlanVolume.tsx (v6 F3).
 */

// The phase and adherence now live in PlanPeriodCard (v6 F2): the period
// calendar replaced the phase bar and the week grid.
// ---------------------------------------------------------------- Progression

const LIFT_CHIP: Record<LiftStatus, { key: MessageKey; tone: string }> = {
  ahead: { key: "planStatus.ahead", tone: " done" },
  on: { key: "planStatus.onTrack", tone: " done" },
  behind: { key: "planStatus.behind", tone: " warm" },
};

/** A weight or a set on one line, so a row wraps between them. */
const unbroken = (text: string) => text.replace(/ /g, "\u00a0");

export function ProgressionCard({
  lifts,
  others,
  bodyweight,
}: {
  lifts: PlanLift[];
  others: OtherLift[];
  /** Whether a progression lift is a bodyweight lift, so its weights read "BW + 10 kg". */
  bodyweight: (lift: PlanLift) => boolean;
}) {
  const { t } = useT();
  const load = (lift: PlanLift, kg: number) =>
    bodyweight(lift) ? addedLoadLabel(kg) : formatWeight(kg);
  return (
    <section className="card status-card" aria-labelledby="status-progression">
      <div className="status-head">
        <h2 id="status-progression">{t("planStatus.progression")}</h2>
        <span className="row-sub">{t("planStatus.progressionHint")}</span>
      </div>
      <ul className="status-rows">
        {lifts.map((lift) => {
          const chip = lift.status ? LIFT_CHIP[lift.status] : null;
          const start =
            lift.start ??
            unbroken(`${load(lift, lift.startKg)} × ${lift.reps}`);
          return (
            <li key={lift.exerciseId}>
              <Link className="status-lift" to={exercisePath(lift.exerciseId)}>
                <span className="status-lift-text">
                  <strong className="row-title">
                    {exerciseDisplayName(lift.exerciseId, lift.name)}
                  </strong>
                  <span className="row-sub">
                    {startNowText(start, lift.now, t("planStatus.noSession"))}
                    {" · "}
                    {t("planStatus.planned", {
                      value: unbroken(load(lift, lift.plannedKg)),
                    })}
                  </span>
                </span>
                {chip && (
                  <span className={"stat-chip" + chip.tone}>{t(chip.key)}</span>
                )}
                <ChevronRight className="chev" size={18} aria-hidden="true" />
              </Link>
            </li>
          );
        })}
        {others.map((lift) => (
          <li key={lift.exerciseId}>
            <Link className="status-lift" to={exercisePath(lift.exerciseId)}>
              <span className="status-lift-text">
                <strong className="row-title">
                  {exerciseDisplayName(lift.exerciseId, lift.name)}
                </strong>
                <span className="row-sub">
                  {startNowText(lift.start, lift.now, "")}
                </span>
              </span>
              <span className="stat-chip muted">{t("planStatus.noPlan")}</span>
              <ChevronRight className="chev" size={18} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- Goals

const PACE: Record<string, { key: MessageKey; tone: string }> = {
  ahead: { key: "goals.ahead", tone: " done" },
  "on-track": { key: "goals.onTrack", tone: " done" },
  behind: { key: "goals.behind", tone: " warm" },
  unknown: { key: "goals.noTrend", tone: " muted" },
};

export function GoalsCard({
  goals,
  today,
  onOpen,
}: {
  goals: GoalCardData[];
  today: string;
  onOpen: (goal: GoalItem) => void;
}) {
  const { t } = useT();
  return (
    <section className="card status-card" aria-labelledby="status-goals">
      <div className="status-head">
        <h2 id="status-goals">{t("planStatus.goals")}</h2>
      </div>
      <ul className="status-rows">
        {goals.map(({ goal, insight }) => {
          const title = goalTitle(goal);
          const { progress, pace, projected } = insight;
          const lift = insight.strength;
          // A lift goal reads its smoothed strength; a bodyweight goal its pace.
          const chip = progress.met
            ? { key: "goals.reached" as MessageKey, tone: " done" }
            : lift
              ? statusChip[lift.trend.status]
              : pace
                ? PACE[pace.kind]
                : null;
          const now =
            progress.current === null
              ? null
              : t(
                  progress.unit === "kg e1RM"
                    ? "planStatus.goalNowE1rm"
                    : "planStatus.goalNow",
                  {
                    value: formatWeight(
                      progress.current,
                      undefined,
                      lift ? 0 : 1,
                    ),
                  },
                );
          const sub = [
            now,
            !progress.met &&
              lift?.ready &&
              t("planStatus.goalReady", {
                lift: goalLiftText(goal, lift.body),
              }),
            !progress.met && lift?.checkin?.due && t("planStatus.goalCheckin"),
            projected &&
              !progress.met &&
              insight.deadline.kind !== "overdue" &&
              t("planStatus.goalAround", {
                date: localizedDate(projected, {
                  day: "numeric",
                  month: "short",
                  ...(projected.slice(0, 4) !== today.slice(0, 4)
                    ? { year: "numeric" }
                    : {}),
                }),
              }),
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={goal.id}>
              <button
                type="button"
                className="status-goal"
                onClick={() => onOpen(goal)}
              >
                <GoalRing
                  size={44}
                  fraction={progress.fraction}
                  done={progress.met}
                  label={t("goals.progressLabel", { title })}
                >
                  {Math.round(progress.fraction * 100)}%
                </GoalRing>
                <span className="status-lift-text">
                  <strong className="row-title">{title}</strong>
                  {sub && <span className="row-sub">{sub}</span>}
                </span>
                {chip && (
                  <span className={"stat-chip" + chip.tone}>{t(chip.key)}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- Next workout

export function NextWorkoutCard({
  date,
  today,
  tomorrow,
  title,
  sub,
  starting,
  onStart,
  exercises,
}: {
  date: string;
  today: string;
  tomorrow: string;
  title: string;
  sub: string;
  /** The routine's exercises, for its badge. */
  exercises?: readonly { exerciseId: string }[];
  starting: boolean;
  onStart: () => void;
}) {
  const { t } = useT();
  // "Nästa pass · i dag", "· i morgon" or "· lördag" (v6 F2).
  const when =
    date === today
      ? t("planStatus.today")
      : date === tomorrow
        ? t("planStatus.tomorrow")
        : localizedDate(date, { weekday: "long" });
  return (
    <section
      className="card status-card status-next-card"
      aria-labelledby="status-next"
    >
      <h2 id="status-next" className="status-next-when">
        {t("planStatus.nextWhen", { when })}
      </h2>
      <div className="status-next">
        {exercises && exercises.length > 0 && (
          <RoutineBadge exercises={exercises} />
        )}
        <span className="status-lift-text">
          <strong className="row-title">{title}</strong>
          {sub && <span className="row-sub">{sub}</span>}
        </span>
        <button
          type="button"
          className="status-play"
          aria-label={t("planStatus.startNext", { name: title })}
          disabled={starting}
          onClick={onStart}
        >
          <Play
            size={20}
            fill="currentColor"
            stroke="none"
            aria-hidden="true"
          />
        </button>
      </div>
    </section>
  );
}
