import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowLeftRight,
  CalendarDays,
  History,
  Layers,
  MoreHorizontal,
  Play,
  Plus,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { useData } from "@/contexts/useData";
import type { RoutineRecord } from "@/data/model";
import type { TodayPick } from "@/data/today";
import { activePlans, currentPlan } from "@/data/plans";
import Sheet from "@/components/ui/Sheet";
import ListRow from "@/components/ui/ListRow";
import RoutineBadge from "@/components/items/RoutineBadge";
import { categoryLabel } from "@/lib/catalogue-labels";
import { fullDayLabel } from "@/lib/dates";
import { lastUsedLabel } from "@/lib/library";
import { PLANS_PATH, planStatusPath } from "@/lib/routes";
import { routineAverageMinutes, routineMeta } from "@/lib/routine-preview";
import { useT } from "@/i18n/useT";

type Props = {
  pick: TodayPick;
  /** Where the day sits in the active plan's phase, if it does. */
  phase: { week: number; weeks: number; deload: boolean } | null;
  /** The user's routines in saved order. */
  routines: RoutineRecord[];
  lastDone: ReadonlyMap<string, string>;
  /** Today. */
  day: string;
  /** The day the card is about: today, or one chosen in the week strip. */
  date: string;
  starting: boolean;
  onStartRoutine: (routine: RoutineRecord) => void;
  /** An empty workout with the picker on these categories. */
  onStartSuggestions: (categories: string[], title: string) => void;
  onStartEmpty: () => void;
  /** "Logga pass": the sheet with a workout or a sport (v6 §S). */
  onLog: () => void;
  /** v6 §S: on a planned day, "Gjorde annan aktivitet". */
  onLogSport?: () => void;
  /** On a planned day that can still change: the day sheet (move, skip). */
  onMove?: () => void;
};

/**
 * Train's "Today" card: the plan's routine, day type or group for the day
 * chosen in the week strip, today at first. On a
 * day with nothing planned (no plan, an empty day or a rest day) it offers an
 * empty workout, with the routine you did longest ago one quiet tap below (see
 * `todayPick`). One big Start, and ⋯ with Change workout, View plan and Log a
 * past workout. An earlier day starts a workout on that date; a day ahead says
 * that its workout is logged today.
 */
export default function TodayCard({
  pick,
  phase,
  routines,
  lastDone,
  day,
  date,
  starting,
  onStartRoutine,
  onStartSuggestions,
  onStartEmpty,
  onLog,
  onLogSport,
  onMove,
}: Props) {
  const { state } = useData();
  const { t } = useT();
  const [sheet, setSheet] = useState<"menu" | "switch" | null>(null);
  const close = () => setSheet(null);
  // View plan opens the current plan's status page, or the plans list without one.
  const plan = currentPlan(activePlans(state.records), date);
  const routineById = (id: string | null) =>
    id ? (routines.find((r) => r.id === id) ?? null) : null;
  const meta = (routine: RoutineRecord) => {
    const done = lastDone.get(routine.id);
    return [
      routineMeta(
        routine.payload.exercises.length,
        routineAverageMinutes(routine.id, state.records),
      ),
      done && t("routines.lastDone", { when: lastUsedLabel(done, day) }),
    ]
      .filter(Boolean)
      .join(" · ");
  };

  const planned = pick.kind === "planned" ? pick.day : null;
  // Nothing planned: the card starts an empty workout; a suggestion stays below.
  const suggested =
    pick.kind === "suggested" ? routineById(pick.routineId) : null;
  const routine = pick.kind === "planned" ? routineById(pick.routineId) : null;
  const categories = planned?.categories ?? [];
  const rest = pick.kind !== "planned" && pick.rest;
  const dayName = date === day ? t("home.today") : fullDayLabel(date);
  // "I dag · Styrkeblock, vecka 3 av 12" inside a plan (v6 A2).
  const label = [
    plan && phase
      ? t("home.dayPlan", {
          day: dayName,
          plan: plan.name,
          week: phase.week,
          weeks: phase.weeks,
        })
      : phase
        ? [
            dayName,
            t("plan.weekOf", { week: phase.week, weeks: phase.weeks }),
          ].join(" · ")
        : dayName,
    phase?.deload && t("plan.deload"),
    rest ? t("home.todayRest") : !planned ? t("home.todayNothing") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  let title: string;
  let sub = "";
  if (planned?.kind === "group") {
    title = planned.title;
    sub = routine
      ? t("home.groupNext", { name: routine.payload.name }) +
        " · " +
        meta(routine)
      : t("home.typeText", {
          categories: categories.map(categoryLabel).join(", "),
        });
  } else if (planned?.kind === "type") {
    title = planned.title;
    sub = t("home.typeText", {
      categories: categories.map(categoryLabel).join(", "),
    });
  } else if (routine) {
    title = routine.payload.name;
    sub = meta(routine);
  } else {
    title = t("home.emptyWorkout");
  }

  const start = () => {
    if (routine) onStartRoutine(routine);
    else if (planned && categories.length)
      onStartSuggestions(categories, planned.title);
    else onStartEmpty();
  };

  return (
    <section className="today-card" aria-labelledby="today-heading">
      <div className="today-card-head">
        <h2 id="today-heading" className="today-label">
          {/* "Today · Week 3 of 12" opens the plan's status page. */}
          {plan && phase ? (
            <Link
              className="today-label-link"
              to={planStatusPath(plan.id)}
              aria-label={t("home.todayPlanLink", { label, name: plan.name })}
            >
              {label}
            </Link>
          ) : (
            label
          )}
        </h2>
        <button
          type="button"
          className="icon-btn"
          aria-label={
            date === day
              ? t("home.todayMenu")
              : t("home.dayMenu", { day: dayName })
          }
          aria-haspopup="dialog"
          onClick={() => setSheet("menu")}
        >
          <MoreHorizontal size={22} aria-hidden="true" />
        </button>
      </div>
      <div className="today-main">
        {routine ? (
          <RoutineBadge exercises={routine.payload.exercises} size={56} />
        ) : (
          <span
            className={"today-tile" + (planned ? "" : " is-empty")}
            aria-hidden="true"
          >
            {planned ? (
              planned.kind === "group" ? (
                <Layers size={28} />
              ) : (
                <Sparkles size={28} />
              )
            ) : (
              <Plus size={30} />
            )}
          </span>
        )}
        <span className="today-text">
          <strong className="today-title">{title}</strong>
          {sub && <span className="row-sub">{sub}</span>}
        </span>
      </div>
      <button
        type="button"
        className="btn-primary btn-block btn-lg"
        disabled={starting}
        onClick={start}
      >
        <Play size={18} fill="currentColor" stroke="none" aria-hidden="true" />
        {starting
          ? t("home.starting")
          : t(date > day ? "home.startToday" : "home.start")}
      </button>
      {date > day && (
        <p className="row-sub today-ahead">{t("home.aheadNote")}</p>
      )}
      {suggested && pick.kind === "suggested" && (
        <button
          type="button"
          className="btn-quiet"
          disabled={starting}
          onClick={() => onStartRoutine(suggested)}
        >
          {t(
            pick.reason === "first"
              ? "home.suggestFirstRoutine"
              : "home.suggestOldestRoutine",
            { name: suggested.payload.name },
          )}
        </button>
      )}
      {planned?.kind === "group" && routine && categories.length > 0 && (
        <button
          type="button"
          className="btn-quiet"
          disabled={starting}
          onClick={() => onStartSuggestions(categories, planned.title)}
        >
          {t("home.startSuggestions")}
        </button>
      )}
      <Sheet open={sheet === "menu"} onClose={close} title={label}>
        <div className="sheet-menu">
          {routines.length > 0 && (
            <button
              type="button"
              className="sheet-menu-item"
              onClick={() => setSheet("switch")}
            >
              <Shuffle size={20} aria-hidden="true" />
              {t("home.switchWorkout")}
            </button>
          )}
          {onMove && (
            <button
              type="button"
              className="sheet-menu-item"
              onClick={() => {
                close();
                onMove();
              }}
            >
              <ArrowLeftRight size={20} aria-hidden="true" />
              {t("home.moveOrSkip")}
            </button>
          )}
          <Link
            className="sheet-menu-item"
            to={plan ? planStatusPath(plan.id) : PLANS_PATH}
          >
            <CalendarDays size={20} aria-hidden="true" />
            {t("home.showPlan")}
          </Link>
          <button
            type="button"
            className="sheet-menu-item"
            disabled={starting}
            onClick={() => {
              close();
              onLog();
            }}
          >
            <History size={20} aria-hidden="true" />
            {t("logChoice.title")}
          </button>
          {/* A sport is also under "Logga pass"; on a planned day it is said
              outright (§S). */}
          {onLogSport && planned && (
            <button
              type="button"
              className="sheet-menu-item"
              onClick={() => {
                close();
                onLogSport();
              }}
            >
              <Activity size={20} aria-hidden="true" />
              {t("sport.didInstead")}
            </button>
          )}
        </div>
      </Sheet>
      <Sheet
        open={sheet === "switch"}
        onClose={close}
        title={t("home.switchWorkout")}
        size={routines.length > 5 ? "full" : undefined}
      >
        <div className="list">
          {routines.map((r) => (
            <ListRow
              key={r.id}
              title={r.payload.name}
              sub={meta(r)}
              trailing={
                <Play
                  className="row-play"
                  size={18}
                  fill="currentColor"
                  stroke="none"
                  aria-hidden="true"
                />
              }
              disabled={starting}
              onClick={() => {
                close();
                onStartRoutine(r);
              }}
            />
          ))}
          {planned && categories.length > 0 && (
            <ListRow
              title={t("home.startSuggestions")}
              sub={t("home.typeText", {
                categories: categories.map(categoryLabel).join(", "),
              })}
              leading={<Sparkles size={20} aria-hidden="true" />}
              disabled={starting}
              onClick={() => {
                close();
                onStartSuggestions(categories, planned.title);
              }}
            />
          )}
        </div>
      </Sheet>
    </section>
  );
}
