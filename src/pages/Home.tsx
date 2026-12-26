import { recordList } from "@/data/shared-records";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { History, Plus } from "lucide-react";
import LogSportSheet from "@/components/sport/LogSportSheet";
import { useLogSport } from "@/hooks/useLogSport";
import { useData } from "@/contexts/useData";
import { useStartWorkout } from "@/hooks/useStartWorkout";
import PageHeader from "@/components/PageHeader";
import ProfileButton from "@/components/ProfileButton";
import ResumeCards from "@/components/home/ResumeCards";
import RoutinesSection from "@/components/home/RoutinesSection";
import TodayCard from "@/components/home/TodayCard";
import TodayDoneCard from "@/components/home/TodayDoneCard";
import { FirstStartCard, GetStarted } from "@/components/home/GetStarted";
import { useProfile } from "@/contexts/useProfile";
import { hasUserData } from "@/i18n";
import WeekCard from "@/components/home/WeekCard";
import type { RoutineRecord } from "@/data/model";
import {
  completedWorkouts,
  draftWorkouts,
  routines as routineRecords,
  runningWorkouts,
} from "@/data/selectors";
import { newWorkout } from "@/data/start";
import { today } from "@/data/model";
import { activePlans, plannedFor } from "@/data/plans";
import { usePlanned } from "@/hooks/usePlanned";
import { useTodayStatus } from "@/hooks/useTodayStatus";
import { phaseWeek } from "@/data/phase";
import { lastDoneByRoutine, todayPick } from "@/data/today";
import { localizedDate } from "@/lib/dates";
import { workoutPath } from "@/lib/routes";
import { readTrainingPreferences } from "@/lib/preferences";
import { autoWorkoutName } from "@/lib/workout-name";
import { useT } from "@/i18n/useT";

/** Swedish weekdays are lower case; as the page title the date starts upper case. */
const capitalize = (text: string) =>
  text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * Train: start training now. The date and the profile avatar, this week (a
 * link to History), the running workout or the Today card, your routines and
 * an empty workout. A tap on a day in the week makes the card, and what is
 * started below it, about that day.
 */
export default function Home() {
  const { state } = useData();
  const { bodyWeightKg } = useProfile();
  // First start (v6 A1): nothing logged, planned or saved yet.
  const firstStart = !hasUserData(state.records, { bodyWeightKg });
  const {
    start: requestStart,
    busy: starting,
    confirmation,
  } = useStartWorkout();
  // The most recently started workout is the running one. Another started
  // workout can arrive from a second device; it is offered separately below.
  const [running, ...otherRunning] = runningWorkouts(state.records);
  const drafts = draftWorkouts(state.records).filter(
    (r) => !otherRunning.includes(r),
  );
  const completed = useMemo(
    () => completedWorkouts(state.records),
    [state.records],
  );
  const navigate = useNavigate();
  const { locale, t } = useT();
  const [params, setParams] = useSearchParams();
  const handledShortcut = useRef(false);
  const [goal] = useState(() => readTrainingPreferences().weeklyGoal);
  // v6 §S: "Logga pass" (a workout or a sport) under "Tomt pass", in Today's
  // ⋯ and on the done card.
  const logSport = useLogSport();
  const day = today();
  // The day chosen in the week strip; null follows today, also past midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? day;
  const selectDay = (next: string) => setPicked(next === day ? null : next);
  const openDay = useRef<((date: string) => void) | null>(null);
  const start = (past = false, routine?: RoutineRecord) =>
    requestStart(newWorkout(recordList(state.records), { routine, past }));
  /** Starts on the chosen day (a day ahead starts today, see newWorkout). */
  const startOnDay = (routine?: RoutineRecord) =>
    requestStart(
      newWorkout(recordList(state.records), { routine, date }),
      undefined,
      true,
    );
  // The home-screen shortcut resumes a running workout instead of replacing it.
  useEffect(() => {
    if (params.get("start") !== "workout" || handledShortcut.current) return;
    handledShortcut.current = true;
    setParams({}, { replace: true });
    if (running) navigate(workoutPath(running.id), { replace: true });
    else void start();
  });

  const planned = usePlanned();
  const todayPlan = planned(date);
  // "Week 3 of 12", and whether it is a deload week, for the day's card.
  const todayPhase = useMemo(() => {
    const plan = plannedFor(activePlans(state.records), date)?.plan;
    return plan ? phaseWeek(plan, date) : null;
  }, [state.records, date]);
  const routines = useMemo(
    () => routineRecords(state.records),
    [state.records],
  );
  const lastDone = useMemo(() => lastDoneByRoutine(completed), [completed]);
  const pick = todayPick(
    todayPlan,
    routines.map((r) => r.id),
    lastDone,
  );
  // Once a workout is finished on the day the card says so instead of
  // offering its workout again.
  const todayState = useTodayStatus(completed, date);
  const todayDone =
    todayState.status.kind !== "open" ? todayState.status : null;
  // A day type or group with categories starts an empty workout and opens the
  // picker on those categories.
  const startWithSuggestions = (categories: string[], title: string) =>
    void requestStart(
      {
        ...newWorkout(recordList(state.records), { date }),
        name: autoWorkoutName({ name: "", exercises: [] }, { plan: title }),
      },
      categories,
      true,
    );
  // The running workout's card stands in for today's, not for another day's.
  const showDay = !running || date !== day;
  // On an earlier day the routines and "Tomt pass" say which day they log.
  const onDate =
    date < day
      ? localizedDate(date, {
          weekday: "short",
          day: "numeric",
          month: "short",
        })
      : null;

  // A log cannot be dated ahead.
  const logDate = date < day ? date : day;

  return (
    <div className="page home-page">
      {confirmation}
      <PageHeader
        title={capitalize(
          new Date().toLocaleDateString(locale, {
            weekday: "long",
            month: "long",
            day: "numeric",
          }),
        )}
        align="first-line"
        action={<ProfileButton />}
      />
      {/* The running workout comes first (v5 A2), then the week. */}
      <ResumeCards
        running={running}
        otherRunning={otherRunning}
        drafts={drafts}
      />
      {!firstStart && (
        <WeekCard
          completed={completed}
          goal={goal}
          day={day}
          planned={planned}
          selected={date}
          onSelect={selectDay}
          openDay={openDay}
        />
      )}
      {showDay && todayDone && (
        <TodayDoneCard
          key={date}
          status={todayDone}
          plan={todayState.plan}
          upcoming={todayState.upcoming}
          day={day}
          date={date}
          starting={starting}
          onLog={() => {
            if (date === day) logSport.show(day, "workout");
            else void startOnDay();
          }}
        />
      )}
      {firstStart && (
        <>
          <FirstStartCard
            starting={starting}
            onStartEmpty={() => void start()}
          />
          <GetStarted />
        </>
      )}
      {!firstStart && showDay && !todayDone && (
        <TodayCard
          key={date}
          pick={pick}
          phase={todayPhase}
          routines={routines}
          lastDone={lastDone}
          day={day}
          date={date}
          starting={starting}
          onStartRoutine={(routine) => void startOnDay(routine)}
          onStartSuggestions={startWithSuggestions}
          onStartEmpty={() => void startOnDay()}
          onLog={() => logSport.show(logDate, "workout")}
          onLogSport={
            date <= day ? () => logSport.show(date, "sport") : undefined
          }
          onMove={
            date >= day && todayPlan && todayPlan.kind !== "rest"
              ? () => openDay.current?.(date)
              : undefined
          }
        />
      )}
      {/* On first start the card above is the one way to an empty workout. */}
      {!firstStart && (
        <>
          <RoutinesSection
            completed={completed}
            day={day}
            exclude={
              showDay && !todayDone && pick.kind === "planned"
                ? pick.routineId
                : null
            }
            on={onDate}
            starting={starting}
            onStart={(routine) => void startOnDay(routine)}
          />
          <button
            type="button"
            className="btn-dashed"
            disabled={starting}
            onClick={() => void startOnDay()}
          >
            <Plus size={20} aria-hidden="true" />
            {starting
              ? t("home.starting")
              : [t("home.emptyWorkout"), onDate].filter(Boolean).join(" · ")}
          </button>
          {/* The done card has its own "Logga pass". */}
          {!todayDone && (
            <button
              type="button"
              className="btn-quiet home-log-sport"
              onClick={() => logSport.show(logDate, "workout")}
            >
              <History size={20} aria-hidden="true" />
              {t("logChoice.title")}
            </button>
          )}
        </>
      )}
      <LogSportSheet
        controller={logSport}
        workout={{
          another: date === day && !!todayDone,
          onToday: () => {
            logSport.close();
            void start();
          },
          onEarlier: () => {
            logSport.close();
            void start(true);
          },
        }}
      />
    </div>
  );
}
