import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { useData } from "@/contexts/useData";
import { useAuth } from "@/contexts/useAuth";
import { useProfile } from "@/contexts/useProfile";
import {
  type Workout,
  type Exercise,
  type WorkoutSet,
  validSet,
  isFromNewerApp,
} from "@/data/model";
import {
  completedWorkouts,
  customCategories,
  doneSetCount,
  setCount,
} from "@/data/selectors";
import { hasLoggedExercise, priorWorkouts } from "@/data/workouts";
import {
  RECORD_KINDS,
  liveRankedRecords,
  recordSetKinds,
} from "@/data/record-rank";
import { finishSummary, volumeAgainstLast } from "@/lib/finish-summary";
import { workoutWeekText } from "@/lib/week-summary";
import { withWorkoutNote } from "@/lib/workout-note";
import { hardSetsPerMuscle, sportMuscles } from "@/data/muscle-map";
import { formatWeight } from "@/lib/units";
import { capToToday, workoutTargets } from "@/data/targets";
import {
  fatigueNote,
  fatigueTargetText,
  lowerTarget,
  lowerTargets,
  restoreTargets,
  type FatigueNote,
} from "@/data/fatigue";
import type { SetTarget } from "@/data/targets";
import FatigueRow, {
  type FatigueRowState,
} from "@/components/workout/FatigueRow";
import FocusStrip from "@/components/workout/FocusStrip";
import FocusView, {
  FocusAction,
  type FocusFacts,
} from "@/components/workout/FocusView";
import {
  draftKey,
  parseFatigueDismissed,
  readDraft,
  writeDraft,
} from "@/lib/drafts";
import { local } from "@/lib/storage";
import { summarize } from "@/data/summary";
import { exerciseMeasure, loadKeyOf } from "@/lib/load-keys";
import { targetRowText, targetSource, targetValueText } from "@/lib/set-target";
import { nextLine } from "@/lib/rest-dock";
import { useWorkoutGoals } from "@/hooks/useWorkoutGoals";
import {
  addExercises,
  appendSet,
  checkHintFor,
  groupComplete,
  toggleGroupCompletion,
  type ExerciseTarget,
} from "@/lib/workout-editor";
import {
  focusSpot,
  headOf,
  openingSet,
  readWorkoutView,
  saveWorkoutView,
  spotAfterCheck,
  stepsInFocus,
  type FocusSpot,
  type WorkoutView,
} from "@/lib/focus-mode";
import { headingMeta, isPerLeg } from "@/lib/exercise-heading";
import { withoutHiddenHolds } from "@/lib/rep-hold";
import { effectiveRest, trainingHaptic } from "@/lib/preferences";
import { opensKeyboard } from "@/lib/visual-viewport";
import { restTier } from "@/data/rest-tiers";
import { catalogueById } from "@/data/catalogue";
import { musclesLookup } from "@/data/exercise-muscles";
import { historyPath, planStatusPath } from "@/lib/routes";
import { usePreviousResults } from "@/hooks/usePreviousResults";
import { useRestTimer } from "@/hooks/useRestTimer";
import { useCardioFields } from "@/hooks/useCardioFields";
import { useRepHold } from "@/hooks/useRepHold";
import { reducedMotion } from "@/hooks/useMessages";
import { useStableCallback } from "@/hooks/useStableCallback";
import { useWorkoutActions } from "@/hooks/useWorkoutActions";
import { useWorkoutAutosave } from "@/hooks/useWorkoutAutosave";
import ExercisePicker from "@/components/ExercisePicker";
import PageHeader from "@/components/PageHeader";
import SportWorkoutEditor from "@/components/sport/SportWorkoutEditor";
import { editableSport, sportIdsLookup } from "@/data/sport";
import BackButton from "@/components/ui/BackButton";
import { usePageBack } from "@/hooks/usePageTransitions";
import ExerciseCard from "@/components/ExerciseCard";
import ConfirmDialog from "@/components/ConfirmDialog";
import ChangeExercisePicker from "@/components/workout/ChangeExercisePicker";
import ExerciseInfoSheet from "@/components/workout/ExerciseInfoSheet";
import ReorderExercisesSheet from "@/components/workout/ReorderExercisesSheet";
import { reorderByIds } from "@/lib/exercise-order";
import { notify } from "@/lib/message-store";
import EditSaveDialog from "@/components/workout/EditSaveDialog";
import FinishSheet from "@/components/workout/FinishSheet";
import ReceiptSheet, { type Receipt } from "@/components/workout/ReceiptSheet";
import NextSetChip from "@/components/workout/NextSetChip";
import WorkoutDock from "@/components/workout/WorkoutDock";
import { NumberPadContext } from "@/components/workout/number-pad-context";
import {
  WorkoutToastContext,
  type WorkoutToastMessage,
} from "@/components/workout/workout-toast";
import WorkoutToast from "@/components/workout/WorkoutToast";
import type { DockNext } from "@/components/workout/RestDock";
import type { PadField, PadTarget } from "@/lib/number-pad";
import { setBadge } from "@/data/drops";
import { labelSet } from "@/data/model";
import { durationLabel } from "@/lib/labels";
import { primeRestSound } from "@/lib/rest-sound";
import { useKeepScreenOn, useWakeLock } from "@/hooks/useWakeLock";
import { wakeLockSupported } from "@/lib/keep-screen-on";
import { useTrainingPreferences } from "@/hooks/useTrainingPreferences";
import { useWeightUnits } from "@/hooks/useWeightUnits";
import { useExerciseSettings } from "@/hooks/useExerciseSettings";
import { carryWeight } from "@/lib/set-editing";
import type { WeightUnit } from "@/lib/units";
import WorkoutBanners from "@/components/workout/WorkoutBanners";
import WorkoutDetailsSheet from "@/components/workout/WorkoutDetailsSheet";
import WorkoutTopBar from "@/components/workout/WorkoutTopBar";
import "@/styles/workout.css";
import { useT } from "@/i18n/useT";
import { autoWorkoutName, workoutTitle } from "@/lib/workout-name";
import { planNote } from "@/lib/plan-note";
import { exerciseDisplayName } from "@/lib/exercise-name";

export default function ActiveWorkout() {
  const { id } = useParams();
  const { state } = useData();
  const { account } = useAuth();
  const { t } = useT();
  const doc = id ? state.records[id] : null;
  if (!doc || doc.deleted || doc.kind !== "workout")
    return (
      <WorkoutUnavailable title={t("workout.notFound")}>
        <p>{t("workout.notFoundText")}</p>
      </WorkoutUnavailable>
    );
  if (isFromNewerApp(doc.payload))
    return (
      <WorkoutUnavailable title={t("workout.newerTitle")}>
        <p>{t("workout.newerText")}</p>
      </WorkoutUnavailable>
    );
  return (
    <OpenWorkout
      key={`${account}:${id}`}
      id={id!}
      account={account}
      workout={doc.payload}
    />
  );
}

/**
 * v6 §S: a logged sport edits in its own form, not as sets. A workout opened
 * as sets stays so until it is left: finishing one that holds a single sport
 * makes it a logged sport, and swapping forms then would lose the reward.
 */
function OpenWorkout({
  id,
  account,
  workout,
}: {
  id: string;
  account: string;
  workout: Workout;
}) {
  const { state } = useData();
  const sport = editableSport(workout, sportIdsLookup(state.records));
  const [asSets] = useState(() => !sport);
  if (sport && !asSets)
    return <SportWorkoutEditor id={id} workout={workout} sport={sport} />;
  return <Editor id={id} account={account} initial={workout} />;
}

/** A workout that cannot open here: the shared page header and a way back. */
function WorkoutUnavailable({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { t } = useT();
  const back = usePageBack("/");
  return (
    <div className="page">
      <PageHeader
        eyebrow={t("workout.eyebrow")}
        title={title}
        notices={false}
        leading={<BackButton onClick={back} />}
      />
      <div className="empty-card" role="status">
        {children}
        <Link to="/" className="btn-secondary">
          {t("workout.backToWorkouts")}
        </Link>
      </div>
    </div>
  );
}

function Editor({
  id,
  account,
  initial,
}: {
  id: string;
  account: string;
  initial: Workout;
}) {
  const { state, save: saveRecord } = useData();
  const { bodyWeightKg } = useProfile();
  const navigate = useNavigate();
  const { t } = useT();
  const autosave = useWorkoutAutosave(id, account, initial);
  const { workout: w, change, changeWith, editing, saved, error } = autosave;
  // Starting from a planned day type opens the picker on its categories, and
  // logging a past workout opens its details sheet to pick the date.
  const location = useLocation();
  const [startState] = useState(
    () =>
      location.state as {
        suggest?: string[];
        details?: boolean;
        /** Added from a long-press menu elsewhere (Library, Progress). */
        add?: ExerciseTarget[];
        /** The page whose running-workout bar opened it: Back goes there. */
        from?: string;
      } | null,
  );
  const cameFrom = startState?.from;
  const suggested = startState?.suggest;
  const [picker, setPicker] = useState(() => !!suggested?.length);
  useEffect(() => {
    if (startState) navigate(location.pathname, { replace: true, state: null });
    // Only the first render reads the state; it is cleared so a reload starts plain.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [finish, setFinish] = useState(false);
  // The exercise shown at a glance (its card's avatar), over the workout.
  const [shownExercise, setShownExercise] = useState<string | null>(null);
  const [details, setDetails] = useState(() => !!startState?.details);
  const [discardChanges, setDiscardChanges] = useState(false);
  const [removeExercise, setRemoveExercise] = useState<Exercise | null>(null);
  const [changing, setChanging] = useState<Exercise | null>(null);
  const rest = useRestTimer(account, id);
  const { busy, complete, reopen, abandon, saveRoutineAndEnd } =
    useWorkoutActions(id, autosave, rest);
  // Only an edit of a finished workout has unsaved changes to compare.
  const dirty = useMemo(
    () => editing && JSON.stringify(w) !== JSON.stringify(initial),
    [editing, w, initial],
  );
  const completed = doneSetCount(w);
  const total = setCount(w);
  const invalidChecked = w.exercises.some((ex) =>
    ex.sets.some((s) => s.done && !validSet(s)),
  );
  const nextSet = w.exercises.flatMap((ex) => ex.sets).find((s) => !s.done);
  // The records the checked sets hold so far, as if finished now: History's
  // ranked model, one per exercise (record-rank.ts).
  const liveRecords = useMemo(
    () => liveRankedRecords(state.records, { id, payload: w }),
    [state.records, id, w],
  );
  const recordsKey = liveRecords
    .map((record) => `${record.set.id}:${record.kinds.join(",")}`)
    .join("|");
  const recordKinds = useMemo(
    () => recordSetKinds(liveRecords),
    // A new Map only when a mark changes, so unchanged cards skip a render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recordsKey],
  );
  const fromRoutine = !!w.routineId;
  const { previous, defaults, historyKey } = usePreviousResults(
    state.records,
    id,
    initial,
    w.date,
  );
  const [trainingPrefs] = useTrainingPreferences();
  const { askRir } = trainingPrefs;
  // Each exercise's weight unit: its own, else the default from Settings.
  const weightUnits = useWeightUnits();
  const { unitFor } = weightUnits;
  // v6 §D5: each exercise's note, weight step and rest time.
  const exerciseSettings = useExerciseSettings();
  const { stepFor } = exerciseSettings;
  const setAskRir = useCallback(
    (exerciseId: string, on: boolean) =>
      exerciseSettings.setAskRir(exerciseId, on, askRir),
    [exerciseSettings, askRir],
  );
  // v6 §D7: each exercise's rest: its own, else the timer's time or its tier.
  const musclesKey = useMemo(
    () =>
      Object.values(state.records)
        .filter((r) => r.kind === "exercise")
        .map((r) => `${r.id}:${r.revision}:${r.localVersion}`)
        .join("|"),
    [state.records],
  );
  const musclesOf = useMemo(
    () => musclesLookup(state.records),
    // musclesKey stands in for the custom exercises it summarises.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [musclesKey],
  );
  const restFor = useCallback(
    (exerciseId: string) => {
      const own = exerciseSettings.restFor(exerciseId);
      const builtin = catalogueById.get(exerciseId);
      const tier = restTier({
        id: exerciseId,
        name: builtin?.name ?? "",
        equipment: exerciseSettings.equipmentFor(exerciseId),
        muscles: musclesOf(exerciseId),
        custom: !builtin,
      });
      return { own, tier, seconds: effectiveRest(trainingPrefs, own, tier) };
    },
    [exerciseSettings, musclesOf, trainingPrefs],
  );
  // Each set's target (double progression, targets.ts), worked out again
  // only when the other finished workouts or the shape of this one change:
  // not on every typed value.
  const latestRecords = useRef(state.records);
  latestRecords.current = state.records;
  const latestWorkout = useRef(w);
  latestWorkout.current = w;
  const shape = w.exercises
    .map(
      (ex) =>
        `${ex.exerciseId}:${ex.repRange ? `${ex.repRange.min}-${ex.repRange.max}` : ""}:${ex.fatigue ?? ""}:` +
        ex.sets
          .map((s) =>
            [s.id, s.section, s.drop ? 1 : 0, loadKeyOf(s), s.measure].join(
              ",",
            ),
          )
          .join(";"),
    )
    .join("|");
  const planKey = JSON.stringify(w.plan ?? null);
  // From finished workouts only: what is typed today never changes these.
  const baseTargets = useMemo(
    () => {
      const workout = latestWorkout.current;
      const found = workoutTargets(
        latestRecords.current,
        { id, payload: workout },
        unitFor,
        stepFor,
      );
      const exerciseOf = new Map(
        workout.exercises.flatMap((ex) =>
          ex.sets.map((s) => [s.id, ex] as const),
        ),
      );
      return new Map(
        [...found].map(([setId, { target, last }]) => {
          const ex = exerciseOf.get(setId);
          // v6 §D10: a target lowered for fatigue is a step lighter today.
          const shown =
            ex?.fatigue === "lowered"
              ? lowerTarget(target, stepFor(ex.exerciseId))
              : target;
          return [setId, { target: shown, last, exerciseId: ex?.exerciseId }];
        }),
      );
    },
    // shape, historyKey and planKey stand in for the records they summarise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [historyKey, shape, planKey, unitFor, stepFor, w.date, id],
  );
  // Today's checked sets only cap them: a set that fell short makes the
  // next ones aim for what was just done, never higher (capToToday).
  const doneKey = w.exercises
    .map((ex) =>
      ex.sets
        .filter((s) => s.done)
        .map((s) => `${s.id}:${s.weight}:${s.reps}`)
        .join(";"),
    )
    .join("|");
  const targets = useMemo(
    () => {
      const capped = capToToday(
        latestWorkout.current,
        new Map([...baseTargets].map(([setId, b]) => [setId, b.target])),
      );
      return new Map(
        [...baseTargets].map(([setId, { last, exerciseId }]) => {
          const shown = capped.get(setId)!;
          const unit = unitFor(exerciseId ?? "");
          return [
            setId,
            {
              text: targetRowText(shown, last, unit),
              // "100 × 6", for the dock's line (v6 B1).
              value: targetValueText(shown, last, unit),
              source: targetSource(shown, last),
            },
          ];
        }),
      );
    },
    // doneKey stands in for the checked sets it summarises.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseTargets, doneKey, unitFor],
  );
  // Lift goals: a mark by the exercise's name, and a check-in or the goal's
  // own lift as a set's target.
  const workoutGoals = useWorkoutGoals({
    records: state.records,
    workout: w,
    historyKey,
    shape,
    unitFor,
    bodyWeightKg,
    targets,
  });
  const deloadWeek = !!w.plan?.deload;

  const cardioFields = useCardioFields();
  const repHold = useRepHold();
  const add = (items: ExerciseTarget[]) =>
    change(addExercises(w, items, previous));
  // An exercise added from another screen's long-press menu: once, on arrival.
  const addedOnArrival = useRef(false);
  useEffect(() => {
    const items = startState?.add;
    if (!items?.length || addedOnArrival.current) return;
    addedOnArrival.current = true;
    add(items);
    notify.success(
      t("menu.addedToWorkout", {
        name: items.map((i) => exerciseDisplayName(i.id, i.name)).join(", "),
      }),
    );
    // Only the first render's state counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // One identity each for the editor's lifetime, so memoised cards only
  // re-render when their own exercise changes.
  const update = useCallback(
    (ex: Exercise) =>
      changeWith((current) => ({
        ...current,
        exercises: current.exercises.map((e) => (e.id === ex.id ? ex : e)),
      })),
    [changeWith],
  );
  const remove = (ex: Exercise) => {
    changeWith((current) => ({
      ...current,
      exercises: current.exercises.filter((e) => e.id !== ex.id),
    }));
    setRemoveExercise(null);
  };
  // Reorder exercises: the card whose menu opened it stays marked while the
  // sheet slides out.
  const [reorderOpen, setReorderOpen] = useState(false);
  const [reorderFrom, setReorderFrom] = useState<string | null>(null);
  const openReorder = useStableCallback((ex: Exercise) => {
    setReorderFrom(ex.id);
    setReorderOpen(true);
  });
  // The new order shows at once and the top bar says Saved; reordering is
  // its own undo.
  const saveOrder = (ids: string[]) =>
    changeWith((current) => ({
      ...current,
      exercises: reorderByIds(current.exercises, ids),
    }));
  const requestRemove = useStableCallback((ex: Exercise) =>
    hasLoggedExercise(ex) ? setRemoveExercise(ex) : remove(ex),
  );
  const setDone = useStableCallback((exerciseId: string) => {
    if (editing) return;
    // The tap that checks a set lets the rest's tone play later.
    primeRestSound();
    // v6 §D7: the checked exercise's own rest, its tier, or none.
    const checked = w.exercises.find((ex) => ex.id === exerciseId);
    rest.start(checked ? restFor(checked.exerciseId).seconds : 0);
    trainingHaptic(rest.preferences.haptics);
  });
  // Every set checked: no rest, the dock is Finish workout.
  const allChecked = total > 0 && completed === total;
  useEffect(() => {
    if (allChecked && !editing) rest.skip();
    // Only when the last set is checked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allChecked]);
  // The screen stays on through a running workout, unless switched off in
  // the workout's details.
  const [keepScreenOn, setKeepScreenOn] = useKeepScreenOn();
  useWakeLock(!editing && keepScreenOn);
  // v6 B2, B13: one toast at the workout's foot; a new one replaces it.
  const [toast, setToast] = useState<
    (WorkoutToastMessage & { id: number }) | null
  >(null);
  const toastId = useRef(0);
  const showToast = useCallback(
    (message: WorkoutToastMessage) =>
      setToast({ ...message, id: ++toastId.current }),
    [],
  );

  // v6 B13, §D10: a muscle already tired before an exercise. The answers
  // ("Behåll målet", or a lowering undone) are kept with this workout's
  // draft on the device.
  const fatigueMode = trainingPrefs.fatigueMode;
  const dismissKey = draftKey(account, "fatigue", id);
  const [dismissed, setDismissed] = useState<string[]>(
    () => readDraft(local, dismissKey, parseFatigueDismissed) ?? [],
  );
  const dismiss = (exerciseId: string, answered = true) =>
    setDismissed((current) => {
      const next = answered
        ? [...new Set([...current, exerciseId])]
        : current.filter((x) => x !== exerciseId);
      writeDraft(local, dismissKey, next.length ? next : null);
      return next;
    });
  // What each lowering changed, for Ångra; and the ones "Automatiskt" made.
  const lowered = useRef(
    new Map<string, { snapshot: Exercise; to: SetTarget }>(),
  );
  const [autoLowered, setAutoLowered] = useState<Record<string, SetTarget>>({});
  // The last finished workout that holds each exercise.
  const earlier = useMemo(
    () =>
      editing
        ? []
        : priorWorkouts(
            Object.values(latestRecords.current),
            {
              id,
              kind: "workout",
              revision: 0,
              deleted: false,
              localVersion: 0,
              dirty: false,
              payload: latestWorkout.current,
            },
            w.date,
          ),
    // historyKey stands in for the records it summarises.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [historyKey, w.date, id, editing],
  );
  const fatigueNotes = new Map<string, FatigueNote>();
  if (!editing && fatigueMode !== "off")
    w.exercises.forEach((ex, index) => {
      if (ex.fatigue === "lowered" || dismissed.includes(ex.id)) return;
      const last = earlier.find((r) =>
        r.payload.exercises.some((e) => e.exerciseId === ex.exerciseId),
      );
      const open = ex.sets.find(
        (s) => s.section === "working" && !s.drop && !s.done,
      );
      const goal = open ? targets.get(open.id)?.source : undefined;
      const note = fatigueNote(
        w,
        index,
        last?.payload ?? null,
        musclesOf,
        stepFor(ex.exerciseId),
        goal && goal.weight != null && goal.reps != null
          ? { weight: goal.weight, reps: goal.reps }
          : null,
      );
      if (note) fatigueNotes.set(ex.id, note);
    });
  // One object per row while it says the same, so memoised cards skip renders.
  const fatigueCache = useRef(new Map<string, [string, FatigueRowState]>());
  const fatigueFor = (ex: Exercise): FatigueRowState => {
    const auto = autoLowered[ex.id];
    const note = fatigueNotes.get(ex.id);
    const state: FatigueRowState =
      auto && ex.fatigue === "lowered"
        ? { kind: "lowered", to: auto }
        : fatigueMode === "suggest" && note
          ? { kind: "suggest", note }
          : null;
    const key = JSON.stringify(state);
    const cached = fatigueCache.current.get(ex.id);
    if (cached && cached[0] === key) return cached[1];
    fatigueCache.current.set(ex.id, [key, state]);
    return state;
  };
  const lowerExercise = (ex: Exercise, to: SetTarget) => {
    lowered.current.set(ex.id, { snapshot: ex, to });
    update(lowerTargets(ex, to));
  };
  const restoreExercise = (exerciseId: string) => {
    const saved = lowered.current.get(exerciseId);
    if (!saved) return;
    lowered.current.delete(exerciseId);
    changeWith((current) => ({
      ...current,
      exercises: current.exercises.map((e) =>
        e.id === exerciseId ? restoreTargets(e, saved.snapshot) : e,
      ),
    }));
  };
  // "Automatiskt": the target is lowered at once, and the row says so.
  const autoKey = [...fatigueNotes.keys()].join("|");
  useEffect(() => {
    if (fatigueMode !== "auto") return;
    for (const ex of latestWorkout.current.exercises) {
      const note = fatigueNotes.get(ex.id);
      if (!note || autoLowered[ex.id]) continue;
      lowerExercise(ex, note.to);
      setAutoLowered((current) => ({ ...current, [ex.id]: note.to }));
    }
    // autoKey stands in for the notes it lists.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoKey, fatigueMode]);
  const onFatigue = useStableCallback(
    (ex: Exercise, choice: "lower" | "keep" | "undo") => {
      const current = w.exercises.find((e) => e.id === ex.id) ?? ex;
      if (choice === "keep") return dismiss(ex.id);
      if (choice === "undo") {
        restoreExercise(ex.id);
        dismiss(ex.id);
        setAutoLowered(({ [ex.id]: _gone, ...rest }) => rest);
        return;
      }
      const note = fatigueNotes.get(ex.id);
      if (!note) return;
      lowerExercise(current, note.to);
      showToast({
        text: t("workout.fatigueLowered", {
          to: fatigueTargetText(note.to, unitFor(ex.exerciseId)),
        }),
        // Ångra puts back the weights, the targets and the row.
        undo: () => restoreExercise(ex.id),
      });
    },
  );
  // The number pad of a live workout (NumberPad.tsx).
  const [padTarget, setPadTarget] = useState<PadTarget | null>(null);
  // The pad asks for RIR when the exercise it types in does (its own choice
  // in its ⋯, else Settings).
  const padExercise = padTarget
    ? w.exercises.find((ex) => ex.sets.some((s) => s.id === padTarget.setId))
    : undefined;
  const padAskRir = padExercise
    ? exerciseSettings.askRirFor(padExercise.exerciseId, askRir)
    : askRir;
  const padApi = useMemo(
    () => ({
      open: (setId: string, field: PadField) => {
        // A text field still focused (a note, a search) would keep the phone's
        // keyboard over the pad: let it go first.
        const active = document.activeElement;
        if (active instanceof HTMLElement && opensKeyboard(active))
          active.blur();
        setPadTarget((current) =>
          current?.setId === setId && current.field === field
            ? current
            : { setId, field },
        );
      },
      coarse:
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(pointer: coarse)").matches,
    }),
    [],
  );
  const changeSet = useCallback(
    (setId: string, edit: (set: WorkoutSet) => WorkoutSet) =>
      changeWith((current) => ({
        ...current,
        exercises: current.exercises.map((ex) =>
          ex.sets.some((s) => s.id === setId)
            ? {
                ...ex,
                // A raised weight carries to the later open sets (R4-17).
                sets: carryWeight(
                  ex.sets,
                  edit(ex.sets.find((s) => s.id === setId)!),
                ),
              }
            : ex,
        ),
      })),
    [changeWith],
  );
  const dockNext = useMemo((): DockNext | null => {
    for (const ex of w.exercises) {
      const index = ex.sets.findIndex((s) => !s.done);
      if (index < 0) continue;
      const set = ex.sets[index];
      const badge = setBadge(ex.sets, index);
      const title = badge.name;
      // v6 B1: "Nästa: Knäböj · set 2 · Mål 100 × 6 (5–7)", else what the
      // set holds.
      const goal = targets.get(set.id)?.value;
      const value = validSet(set)
        ? labelSet(set, true, unitFor(ex.exerciseId))
        : null;
      const label = nextLine(
        exerciseDisplayName(ex.exerciseId, ex.name),
        badge.tone === "working" ? Number(badge.text) : title,
        goal ?? null,
        goal ? ex.repRange : null,
      );
      return {
        setId: set.id,
        title,
        label: goal || !value ? label : `${label} · ${value}`,
      };
    }
    return null;
  }, [w.exercises, unitFor, targets]);
  // The workout's records in words, strongest first, with last time's best.
  const recordLines = () =>
    [...liveRecords]
      .sort((a, b) => RECORD_KINDS.indexOf(a.top) - RECORD_KINDS.indexOf(b.top))
      .map((record) => {
        const unit = unitFor(record.exerciseId);
        // The heaviest working set of the exercise before today.
        let best: WorkoutSet | null = null;
        for (const r of earlier)
          for (const ex of r.payload.exercises) {
            if (ex.exerciseId !== record.exerciseId) continue;
            for (const s of ex.sets)
              if (
                s.done &&
                s.section === "working" &&
                !s.drop &&
                validSet(s) &&
                s.weight !== null &&
                (!best ||
                  s.weight > (best.weight ?? 0) ||
                  (s.weight === best.weight &&
                    (s.reps ?? 0) > (best.reps ?? 0)))
              )
                best = s;
          }
        const more = (record.set.weight ?? 0) - (best?.weight ?? 0);
        return {
          text: `${exerciseDisplayName(record.exerciseId, record.name)} ${labelSet(record.set, false, unit)}`,
          previous: best ? labelSet(best, false, unit) : null,
          gain:
            best && more > 0 && record.set.load === best.load
              ? `+${formatWeight(more, unit)}`
              : null,
        };
      });
  // The Finish sheet's numbers, as it opens (v6 B9): the strongest record
  // with last time's best, the sets and the volume.
  const finishData = useMemo(
    () => finishSummary(w, finish ? recordLines() : []),
    // Read as the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finish],
  );
  const minutesSoFar = () =>
    w.duration ??
    (w.startedAt
      ? Math.max(0, Math.floor((Date.now() - w.startedAt) / 60000))
      : null);
  const finishMinutes = useMemo(
    minutesSoFar,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finish],
  );
  const leave = () => {
    if (editing && dirty) setDiscardChanges(true);
    else navigate(editing ? historyPath(id) : (cameFrom ?? "/"));
  };
  // A finished workout shows its receipt before Train.
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const save = () => {
    if (editing) return void complete(false);
    const others = completedWorkouts(state.records).filter((r) => r.id !== id);
    const planRecord = w.plan ? state.records[w.plan.planId] : undefined;
    const lines = recordLines();
    const summary = finishSummary(w, lines);
    const named = {
      ...w,
      name: autoWorkoutName(w, {}, customCategories(state.records)),
    };
    const next: Receipt = {
      name: workoutTitle(named.name),
      first: others.length === 0,
      week: workoutWeekText(
        state.records,
        { id, payload: w },
        others,
        trainingPrefs.weeklyGoal,
      ),
      muscles: Object.fromEntries(hardSetsPerMuscle([w], musclesOf)),
      trained: sportMuscles([w], musclesOf, sportIdsLookup(state.records)),
      records: lines,
      done: summary.done,
      volumeKg: summary.volumeKg,
      volumeDelta: volumeAgainstLast(
        named,
        earlier.map((r) => r.payload),
      ),
      minutes: minutesSoFar(),
      note: w.note ?? "",
      plan:
        planRecord?.kind === "plan" && !planRecord.deleted
          ? { id: planRecord.id, name: planRecord.payload.name }
          : undefined,
    };
    void complete(false, { stay: true }).then((saved) => {
      if (!saved) return;
      setFinish(false);
      setReceipt(next);
    });
  };
  // With every set checked there is nothing to ask: Avsluta saves, and the
  // receipt can undo it. Otherwise the sheet says what is left out.
  const requestFinish = () => {
    setPadTarget(null);
    if (!editing && allChecked) save();
    else setFinish(true);
  };
  const saveNote = (note: string) => {
    const stored = state.records[id];
    if (stored?.kind !== "workout" || stored.deleted) return;
    saveRecord(id, "workout", withWorkoutNote(stored.payload, note)).catch(() =>
      notify.error(t("receipt.noteFailed")),
    );
  };
  const receiptDone = () => {
    setReceipt(null);
    navigate("/");
    notify.success(t("finish.savedInCalendar"));
  };

  // The focus view: one exercise at a time, kept for this workout only.
  const [view, setView] = useState<WorkoutView>(() => readWorkoutView(id));
  const [focusAt, setFocusAt] = useState<FocusSpot | null>(null);
  const focused = !editing && view === "focus" && w.exercises.length > 0;
  const spot = focused ? focusSpot(w.exercises, focusAt) : null;
  const spotExercise = w.exercises.find((ex) => ex.id === spot?.exerciseId);
  const holdOf = (ex: Exercise) =>
    repHold.holdFor(ex.exerciseId) && exerciseMeasure(ex.sets) === "reps";
  const changeView = (next: WorkoutView) => {
    setPadTarget(null);
    saveWorkoutView(id, next);
    setView(next);
    setFocusAt(null);
    window.scrollTo(0, 0);
  };
  const goToExercise = (exerciseId: string) => {
    const ex = w.exercises.find((e) => e.id === exerciseId);
    if (!ex) return;
    setPadTarget(null);
    if (focused) return setFocusAt({ exerciseId, setId: openingSet(ex) });
    const cards = document.querySelectorAll(".workout-editor > .ex-card");
    cards[w.exercises.indexOf(ex)]?.scrollIntoView({
      block: "start",
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  };
  // The pad walks the sets by itself (a drop, the next set): the view follows.
  const padSetId = padTarget?.setId;
  useEffect(() => {
    const ex = padSetId
      ? latestWorkout.current.exercises.find((e) =>
          e.sets.some((s) => s.id === padSetId),
        )
      : undefined;
    if (ex) setFocusAt({ exerciseId: ex.id, setId: padSetId! });
  }, [padSetId, latestWorkout]);
  // The pad scrolled the numbers clear of itself: back to the top after it.
  const padWasOpen = useRef(false);
  useEffect(() => {
    if (padWasOpen.current && !padSetId && focused)
      window.scrollTo({
        top: 0,
        behavior: reducedMotion() ? "auto" : "smooth",
      });
    padWasOpen.current = !!padSetId;
  }, [padSetId, focused]);
  const focusFacts = (ex: Exercise): FocusFacts => {
    const equipment = exerciseSettings.equipmentFor(ex.exerciseId);
    const unit = unitFor(ex.exerciseId);
    return {
      lastSession: previous.get(ex.exerciseId),
      unit,
      step: stepFor(ex.exerciseId),
      // The plates are in kilograms.
      barbell: equipment === "barbell" && unit === "kg",
      equipment: headingMeta({
        equipment,
        step: stepFor(ex.exerciseId),
        perHand: equipment === "dumbbell",
        perLeg: isPerLeg(ex.exerciseId),
        unit,
      }),
      askRir: exerciseSettings.askRirFor(ex.exerciseId, askRir),
      note: exerciseSettings.noteFor(ex.exerciseId),
      planNote: planNote(w.plan, ex.exerciseId, unit),
      fatigue: (
        <FatigueRow
          state={fatigueFor(ex)}
          unit={unit}
          onLower={() => onFatigue(ex, "lower")}
          onKeep={() => onFatigue(ex, "keep")}
          onUndo={() => onFatigue(ex, "undo")}
        />
      ),
    };
  };
  // "Klar med set 2": the set and its drops, as the list's ✓ checks them.
  const head =
    spot && spotExercise && stepsInFocus(spotExercise, holdOf(spotExercise))
      ? headOf(spotExercise.sets, spot.setId)
      : null;
  const headSet = head && spotExercise!.sets[head.index];
  const toggleFocused = () => {
    if (!spotExercise || !head || !headSet) return;
    const hint = checkHintFor(spotExercise.sets, head.index);
    if (hint) return showToast({ text: hint });
    const sets = toggleGroupCompletion(
      spotExercise.sets,
      headSet.id,
      bodyWeightKg,
    );
    // The set as the row would save it: without a hold it does not show.
    const next = {
      ...spotExercise,
      sets: withoutHiddenHolds(spotExercise.sets, sets),
    };
    update(next);
    const at = { exerciseId: next.id, setId: headSet.id };
    if (headSet.done) return setFocusAt(at);
    setDone(next.id);
    setFocusAt(
      spotAfterCheck(
        w.exercises.map((ex) => (ex.id === next.id ? next : ex)),
        at,
      ),
    );
  };

  // Checked values are editable while editing, so say why Save is off.
  const saveStatus = editing
    ? invalidChecked
      ? t("workout.fixMarked")
      : dirty
        ? t("workout.unsaved")
        : t("workout.saved")
    : error
      ? t("workout.needsAttention")
      : saved
        ? t("workout.saved")
        : t("workout.saving");

  const card = (ex: Exercise) => (
    <ExerciseCard
      key={ex.id}
      exercise={ex}
      lastSession={previous.get(ex.exerciseId)}
      bodyWeightKg={bodyWeightKg}
      // Only the card holding the next set needs to know which it is.
      nextSetId={
        ex.sets.some((s) => s.id === nextSet?.id) ? nextSet?.id : undefined
      }
      unlockChecked={editing}
      defaults={defaults.get(ex.exerciseId)}
      // The Deload tag says it; a plain "Deload week" line would repeat it.
      planNote={
        deloadWeek && w.plan?.loads?.[ex.exerciseId] === undefined
          ? undefined
          : planNote(w.plan, ex.exerciseId, unitFor(ex.exerciseId))
      }
      deload={deloadWeek}
      targets={editing ? undefined : workoutGoals.targets}
      goalMark={editing ? undefined : workoutGoals.marks.get(ex.exerciseId)}
      askRir={!editing && exerciseSettings.askRirFor(ex.exerciseId, askRir)}
      rirChoice={exerciseSettings.askRirFor(ex.exerciseId, askRir)}
      onAskRir={editing ? undefined : setAskRir}
      onShowExercise={setShownExercise}
      onChange={update}
      onReorderExercises={w.exercises.length > 1 ? openReorder : undefined}
      onRemove={requestRemove}
      onChangeExercise={setChanging}
      onSetDone={setDone}
      records={recordKinds}
      restChip={!editing}
      cardioFields={cardioFields.fieldsFor(ex.exerciseId)}
      onCardioFields={cardioFields.setFields}
      repHold={repHold.holdFor(ex.exerciseId)}
      onRepHold={repHold.setHold}
      weightUnit={unitFor(ex.exerciseId)}
      defaultWeightUnit={weightUnits.defaultUnit}
      onWeightUnit={weightUnits.setUnit}
      equipment={exerciseSettings.equipmentFor(ex.exerciseId)}
      weightStep={exerciseSettings.stepFor(ex.exerciseId)}
      note={exerciseSettings.noteFor(ex.exerciseId)}
      onNote={exerciseSettings.setNote}
      onWeightStep={exerciseSettings.setStep}
      restSeconds={restFor(ex.exerciseId).seconds}
      restOwn={restFor(ex.exerciseId).own}
      restTier={restFor(ex.exerciseId).tier}
      onRestOwn={exerciseSettings.setRest}
      fatigue={editing ? null : fatigueFor(ex)}
      onFatigue={onFatigue}
    />
  );

  return (
    <div
      className={"workout-editor" + (focused ? " is-focused" : "")}
      aria-busy={busy}
    >
      <WorkoutTopBar
        workout={w}
        editing={editing}
        busy={busy}
        completed={completed}
        total={total}
        saveStatus={saveStatus}
        saveError={editing ? invalidChecked : !!error}
        finishDisabled={
          busy || invalidChecked || (!editing && !!error) || (editing && !dirty)
        }
        onLeave={leave}
        onDetails={() => setDetails(true)}
        onFinish={requestFinish}
      />
      <WorkoutBanners
        changedElsewhere={autosave.changedElsewhere}
        error={error}
        editing={editing}
        busy={busy}
        onLoadLatest={autosave.loadLatest}
        onKeepMine={autosave.keepMine}
        onRetry={() => change(w)}
      />
      {!editing && w.exercises.length > 0 && (
        <FocusStrip
          exercises={w.exercises}
          currentId={spot?.exerciseId ?? null}
          view={view}
          onView={changeView}
          onGo={goToExercise}
        />
      )}
      <WorkoutToastContext.Provider value={editing ? null : showToast}>
        <NumberPadContext.Provider value={editing ? null : padApi}>
          {focused && spot ? (
            <FocusView
              exercises={w.exercises}
              spot={spot}
              onSpot={setFocusAt}
              factsOf={focusFacts}
              cardFor={(ex) => (stepsInFocus(ex, holdOf(ex)) ? null : card(ex))}
              targets={workoutGoals.targets}
              changeSet={changeSet}
              onAddSet={(ex) => {
                const next = appendSet(ex, defaults.get(ex.exerciseId));
                update(next);
                setFocusAt({
                  exerciseId: ex.id,
                  setId: next.sets[next.sets.length - 1].id,
                });
              }}
              onShowExercise={setShownExercise}
            />
          ) : (
            w.exercises.map(card)
          )}
          {/* Finish has the check's place: a last set is undone here. */}
          {focused && allChecked && headSet && (
            <button
              type="button"
              className="text-button focus-undo"
              onClick={toggleFocused}
            >
              {t("focus.undo", {
                set: setBadge(spotExercise!.sets, head!.index).name,
              })}
            </button>
          )}
        </NumberPadContext.Provider>
      </WorkoutToastContext.Provider>
      <ReorderExercisesSheet
        open={reorderOpen}
        exercises={w.exercises}
        currentId={reorderFrom}
        onSave={saveOrder}
        onClose={() => setReorderOpen(false)}
      />
      <ExerciseInfoSheet
        exerciseId={shownExercise}
        name={w.exercises.find((e) => e.exerciseId === shownExercise)?.name}
        onClose={() => setShownExercise(null)}
      />
      <ChangeExercisePicker
        exercise={changing}
        defaults={defaults}
        onClose={() => setChanging(null)}
        onChange={update}
      />
      {focused ? null : w.exercises.length ? (
        <button
          type="button"
          className="add-exercise"
          onClick={() => setPicker(true)}
          disabled={busy}
        >
          <Plus size={18} aria-hidden="true" />
          {t("workout.addExercise")}
        </button>
      ) : (
        <button
          type="button"
          className="btn-primary add-first"
          onClick={() => setPicker(true)}
          disabled={busy}
        >
          <Plus size={21} aria-hidden="true" />
          {t("workout.addFirst")}
        </button>
      )}
      <div className="float-stack">
        {/* v6 B2, B13: the toast at the workout's foot. */}
        <WorkoutToast message={toast} onDone={() => setToast(null)} />
        {!padTarget && !toast && !focused && (
          <NextSetChip setId={nextSet?.id} pad={editing ? null : padApi} />
        )}
      </div>
      {!editing && (
        <WorkoutDock
          rest={{
            rest,
            allChecked,
            next: dockNext,
            totalSets: total,
            minutes: durationLabel(
              Math.max(
                0,
                Math.floor((Date.now() - (w.startedAt ?? Date.now())) / 60000),
              ),
            ),
            finishDisabled: busy || !!error,
            onFinish: requestFinish,
          }}
          action={
            // With every set checked the dock's Finish has this place.
            headSet && !allChecked ? (
              <FocusAction
                setId={headSet.id}
                name={setBadge(spotExercise!.sets, head!.index).name}
                done={headSet.done}
                ready={
                  headSet.done || groupComplete(spotExercise!.sets, head!.index)
                }
                onToggle={toggleFocused}
              />
            ) : undefined
          }
          pad={{
            target: padTarget,
            setTarget: setPadTarget,
            workout: w,
            previous,
            unitFor,
            changeSet,
            targets: workoutGoals.targets,
            stepFor: exerciseSettings.stepFor,
            equipmentFor: exerciseSettings.equipmentFor,
            askRir: padAskRir,
          }}
        />
      )}
      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        onAdd={add}
        suggested={suggested}
      />
      <WorkoutDetailsSheet
        open={details}
        onClose={() => setDetails(false)}
        workout={w}
        onChange={change}
        // Only a running workout, and only where the browser can do it.
        keepScreenOn={
          !editing && wakeLockSupported()
            ? { on: keepScreenOn, onChange: setKeepScreenOn }
            : undefined
        }
      />
      <ConfirmDialog
        open={!!removeExercise}
        title={t("workout.removeTitle", {
          name: removeExercise
            ? exerciseDisplayName(
                removeExercise.exerciseId,
                removeExercise.name,
              )
            : "",
        })}
        description={t("workout.removeText")}
        cancelLabel={t("workout.keepExercise")}
        confirmLabel={t("workout.removeExercise")}
        onCancel={() => setRemoveExercise(null)}
        onConfirm={() => removeExercise && remove(removeExercise)}
      />
      <ConfirmDialog
        open={discardChanges}
        title={t("workout.discardTitle")}
        description={t("workout.discardText")}
        cancelLabel={t("workout.keepEditing")}
        confirmLabel={t("workout.discardChanges")}
        onCancel={() => setDiscardChanges(false)}
        onConfirm={() => {
          autosave.discard();
          navigate(historyPath(id));
        }}
      />
      {editing ? (
        <EditSaveDialog
          open={finish}
          name={workoutTitle(w.name)}
          completed={completed}
          total={total}
          invalidChecked={invalidChecked}
          busy={busy}
          onCancel={() => setFinish(false)}
          onConfirm={save}
        />
      ) : (
        <FinishSheet
          open={finish}
          onClose={() => setFinish(false)}
          name={workoutTitle(w.name)}
          exercises={w.exercises.length}
          summary={finishData}
          minutes={finishMinutes}
          busy={busy}
          onSave={save}
          onSaveRoutine={() => void saveRoutineAndEnd()}
          onAbandon={() => void abandon()}
        />
      )}
      {receipt && (
        <ReceiptSheet
          receipt={receipt}
          busy={busy}
          onNote={saveNote}
          onPlan={() => {
            setReceipt(null);
            navigate(planStatusPath(receipt.plan!.id));
          }}
          onUndo={(note) =>
            void reopen((current) => ({ ...current, note })).then(
              (done) => done && setReceipt(null),
            )
          }
          onDone={receiptDone}
        />
      )}
    </div>
  );
}
