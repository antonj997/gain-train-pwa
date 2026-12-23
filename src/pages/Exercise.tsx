import { recordList } from "@/data/shared-records";
import ExerciseAvatar from "@/components/items/ExerciseAvatar";
import { useMemo, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { MoreHorizontal, Play, Star } from "lucide-react";
import { notify } from "@/lib/message-store";
import { useData } from "@/contexts/useData";
import { useProfile } from "@/contexts/useProfile";
import { useAuth } from "@/contexts/useAuth";
import { cardioProgressFor, progressFor } from "@/data/analytics";
import { exerciseRecords, exerciseSessions } from "@/data/exercise-records";
import { exerciseOverview } from "@/data/exercise-overview";
import { favouriteChange } from "@/data/exercises";
import { exerciseMuscles } from "@/data/exercise-muscles";
import { today } from "@/data/model";
import {
  completedWorkouts,
  customCategories,
  customDefaults,
} from "@/data/selectors";
import { newWorkout } from "@/data/start";
import { lastSessions } from "@/data/workouts";
import CardioProgressDetail from "@/components/CardioProgressDetail";
import ExerciseHistory from "@/components/exercise/ExerciseHistory";
import ExerciseMuscles from "@/components/exercise/ExerciseMuscles";
import ExerciseOverview from "@/components/exercise/ExerciseOverview";
import PageGrab from "@/components/exercise/PageGrab";
import ExerciseRecords from "@/components/exercise/ExerciseRecords";
import LibraryExerciseMenu from "@/components/library/LibraryExerciseMenu";
import PageHeader from "@/components/PageHeader";
import BackButton from "@/components/ui/BackButton";
import Segmented from "@/components/ui/Segmented";
import { useHiddenExercises } from "@/hooks/useHiddenExercises";
import { useCardioFields } from "@/hooks/useCardioFields";
import { useWeightUnits } from "@/hooks/useWeightUnits";
import { usePageBack } from "@/hooks/usePageTransitions";
import { useRetainedDraft } from "@/hooks/useRetainedDraft";
import { useSharedExercises } from "@/hooks/useSharedExercises";
import { useStartWorkout } from "@/hooks/useStartWorkout";
import { useExerciseSettings } from "@/hooks/useExerciseSettings";
import { daysAgo } from "@/lib/dates";
import { draftKey, parseCustomDraft } from "@/lib/drafts";
import { libraryExercises, type LibraryExercise } from "@/lib/library";
import { exerciseEditPath } from "@/lib/routes";
import { addExercises } from "@/lib/workout-editor";
import { autoWorkoutName } from "@/lib/workout-name";
import { useT } from "@/i18n/useT";
import { exerciseDisplayName, exerciseSubtitle } from "@/lib/exercise-name";

type Tab = "overview" | "history" | "records";
const tabs = [
  { value: "overview", label: "exercise.overview" },
  { value: "history", label: "exercise.history" },
  { value: "records", label: "exercise.records" },
] as const;

/**
 * One exercise, from anywhere it is shown: its Overview (the latest and best
 * results and the chart), its History (every session's sets) and its Records.
 * The header holds the Library row's actions. `?tab=` picks the segment.
 */
export default function ExercisePage() {
  const { id = "" } = useParams();
  const { state, save } = useData();
  const { account } = useAuth();
  const { t } = useT();
  const navigate = useNavigate();
  const back = usePageBack("/library?tab=exercises");
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab =
    requested === "history" || requested === "records" ? requested : "overview";
  const { hidden, setHidden } = useHiddenExercises();
  const { fieldsFor } = useCardioFields();
  // The exercise's own weight unit, else the default from Settings.
  const { unitFor } = useWeightUnits();
  const weightUnit = unitFor(id);
  const [menu, setMenu] = useState<LibraryExercise | null>(null);
  const workoutStart = useStartWorkout();
  const { stepFor } = useExerciseSettings();
  const draft = useRetainedDraft(
    draftKey(account, "exercise"),
    parseCustomDraft,
  );
  const shared = useSharedExercises({
    browsing: false,
    // A draft of this exercise in the Library editor follows its shared id.
    onSharedId: (exerciseId, sharedId) => {
      const edit = draft.value;
      if (edit?.id !== exerciseId) return;
      const data = structuredClone(edit.data);
      if (sharedId) data.sharedId = sharedId;
      else delete data.sharedId;
      draft.replace({ ...edit, data });
    },
  });
  const now = today();
  const { bodyWeightKg } = useProfile();
  const records = recordList(state.records);
  const exercise = useMemo(
    () =>
      libraryExercises(state.records, hidden, unitFor).find((e) => e.id === id),
    [state.records, hidden, id, unitFor],
  );
  const strength = useMemo(
    () => progressFor(records, bodyWeightKg).find((item) => item.id === id),
    [records, bodyWeightKg, id],
  );
  const cardio = useMemo(
    () => cardioProgressFor(records).find((item) => item.id === id),
    [records, id],
  );
  const sessions = useMemo(() => exerciseSessions(records, id), [records, id]);
  const best = useMemo(() => exerciseRecords(records, id), [records, id]);
  const muscles = useMemo(
    () => exerciseMuscles(state.records, id),
    [state.records, id],
  );
  const overview = useMemo(
    () => (strength ? exerciseOverview(sessions, bodyWeightKg) : null),
    [strength, sessions, bodyWeightKg],
  );
  // A deleted custom exercise still has its sessions, under the name it had.
  const name = exercise?.name ?? strength?.name ?? cardio?.name ?? null;
  // The name as shown; a new workout keeps the stored one.
  const shownName = name === null ? null : exerciseDisplayName(id, name);

  const header = (
    <PageHeader
      eyebrow={t("exercise.eyebrow")}
      title={shownName ?? t("exercise.notFoundTitle")}
      notices={false}
      leading={<BackButton onClick={back} />}
      action={
        exercise && (
          <div className="page-header-actions">
            <button
              type="button"
              className={"icon-btn" + (exercise.favourite ? " starred" : "")}
              aria-label={t(
                exercise.favourite
                  ? "exercises.unfavouriteNamed"
                  : "exercises.favouriteNamed",
                { name: shownName },
              )}
              aria-pressed={exercise.favourite}
              onClick={() => void toggleFavourite(exercise)}
            >
              <Star
                size={22}
                aria-hidden="true"
                fill={exercise.favourite ? "currentColor" : "none"}
              />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={t("exercises.moreFor", { name: shownName })}
              onClick={() => setMenu(exercise)}
            >
              <MoreHorizontal size={22} aria-hidden="true" />
            </button>
          </div>
        )
      }
    />
  );

  if (name === null)
    return (
      <div className="page exercise-page">
        {header}
        <div className="empty-card" role="status">
          <h2>{t("exercise.notFoundTitle")}</h2>
          <p>{t("exercise.notFoundText")}</p>
          <Link to="/library?tab=exercises" className="btn-secondary">
            {t("exercise.backToLibrary")}
          </Link>
        </div>
      </div>
    );

  async function toggleFavourite(e: LibraryExercise) {
    try {
      const change = favouriteChange(state.records, e);
      await save(change.id, "exercise", change.payload, change.deleted);
    } catch {
      notify.error(t("exercises.favouriteFailed"));
    }
  }
  const toggleHidden = async (e: LibraryExercise, hide: boolean) => {
    try {
      await setHidden(e.id, hide);
      setMenu(null);
      notify(
        t(hide ? "exercises.hidden" : "exercises.back", {
          name: exerciseDisplayName(e.id, e.name),
        }),
      );
    } catch {
      notify.error(
        t(hide ? "exercises.hideFailed" : "exercises.unhideFailed", {
          name: exerciseDisplayName(e.id, e.name),
        }),
      );
    }
  };
  const startWith = () => {
    const base = newWorkout(records);
    const withExercise = addExercises(
      base,
      [{ id, name, ...customDefaults(state.records).get(id) }],
      lastSessions(completedWorkouts(records)),
    );
    void workoutStart.start({
      ...withExercise,
      name: autoWorkoutName(
        { name: "", exercises: withExercise.exercises },
        {},
        customCategories(state.records),
      ),
    });
  };

  const subtitle = exercise
    ? exerciseSubtitle({
        id: exercise.id,
        equipment: exercise.equipment,
        category: exercise.category,
        custom: exercise.custom,
        englishName: exercise.name,
      })
    : "";
  const mapRow = exercise ? (
    <ExerciseMuscles
      muscles={muscles}
      name={shownName ?? exercise.name}
      editPath={exercise.custom ? exerciseEditPath(exercise.id) : undefined}
    />
  ) : null;
  const logged = sessions.length > 0;
  return (
    <div className="page exercise-page">
      {workoutStart.confirmation}
      {/* Opened from somewhere in the app: a drag down goes back there. */}
      {window.history.state?.idx > 0 && <PageGrab onClose={back} />}
      {header}
      {exercise && (
        <div className="exercise-identity">
          <ExerciseAvatar
            exerciseId={exercise.id}
            category={exercise.category}
            size="lg"
          />
          <p className="exercise-meta">
            {/* v6 D2: "skivstång · Bench Press", as in Bibliotek. */}
            {subtitle && <span>{subtitle}</span>}
            {exercise.custom && (
              <span className="stat-chip">{t("exercises.mine")}</span>
            )}
            {exercise.sharedId && (
              <span className="stat-chip strong">{t("exercises.shared")}</span>
            )}
            {exercise.hidden && (
              <span className="stat-chip muted">
                {t("exercise.hiddenChip")}
              </span>
            )}
          </p>
        </div>
      )}
      {exercise?.note && <p className="row-sub">{exercise.note}</p>}
      {logged && (
        <Segmented<Tab>
          label={t("exercise.tabs")}
          value={tab}
          options={tabs.map(({ value, label }) => ({ value, label: t(label) }))}
          onChange={(next) =>
            setParams(next === "overview" ? {} : { tab: next }, {
              replace: true,
            })
          }
        />
      )}
      {!logged && (
        <div className="empty-card" role="status">
          <h2>{t("exercise.neverTitle")}</h2>
          <p>{t("exercise.neverText", { name: shownName })}</p>
        </div>
      )}
      {logged && tab === "overview" && overview && (
        <ExerciseOverview
          exerciseId={id}
          name={shownName ?? name}
          overview={overview}
          sessions={sessions}
          records={records}
          today={now}
          weightUnit={weightUnit}
          stepFor={stepFor}
          mapRow={mapRow}
          onHistory={() => setParams({ tab: "history" }, { replace: true })}
        />
      )}
      {logged && tab === "overview" && !strength && cardio && (
        <CardioProgressDetail
          item={cardio}
          cutoffDate={daysAgo(30)}
          distanceUnit={fieldsFor(id).distanceUnit}
        />
      )}
      {logged && tab === "history" && (
        <ExerciseHistory
          sessions={sessions}
          distanceUnit={fieldsFor(id).distanceUnit}
          weightUnit={weightUnit}
        />
      )}
      {logged && tab === "records" && (
        <ExerciseRecords records={best} weightUnit={weightUnit} />
      )}
      {/* The strength Overview holds the map row under Senast (D2). */}
      {(!logged || (tab === "overview" && !overview)) && mapRow}
      {(tab === "overview" || !logged) && (
        <button
          type="button"
          className="btn-secondary btn-block"
          disabled={workoutStart.busy}
          onClick={startWith}
        >
          <Play size={18} aria-hidden="true" />
          {t("exercise.start")}
        </button>
      )}
      <LibraryExerciseMenu
        exercise={menu}
        now={now}
        canShare={shared.canShare}
        sharing={shared.sharing}
        onClose={() => setMenu(null)}
        onToggleFavourite={(e) => {
          void toggleFavourite(e);
          setMenu(null);
        }}
        onEdit={(e) => {
          setMenu(null);
          navigate(exerciseEditPath(e.id));
        }}
        onShare={async (e) => {
          if (await shared.share(e)) setMenu(null);
        }}
        onStopSharing={async (e) => {
          if (await shared.stopSharing(e)) setMenu(null);
        }}
        onToggleHidden={(e) => void toggleHidden(e, !e.hidden)}
      />
    </div>
  );
}
