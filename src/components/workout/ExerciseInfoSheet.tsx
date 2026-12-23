import { recordList } from "@/data/shared-records";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Star } from "lucide-react";
import CardioProgressDetail from "@/components/CardioProgressDetail";
import { MuscleDetail } from "@/components/exercise/ExerciseMuscles";
import ExerciseOverview from "@/components/exercise/ExerciseOverview";
import Sheet from "@/components/ui/Sheet";
import { useData } from "@/contexts/useData";
import { useProfile } from "@/contexts/useProfile";
import { cardioProgressFor, progressFor } from "@/data/analytics";
import { exerciseSessions } from "@/data/exercise-records";
import { exerciseOverview } from "@/data/exercise-overview";
import { exerciseMuscles } from "@/data/exercise-muscles";
import { favouriteChange } from "@/data/exercises";
import { helpingMuscles, mainMuscles } from "@/data/exercise-muscles";
import { today } from "@/data/model";
import { useCardioFields } from "@/hooks/useCardioFields";
import { useExerciseSettings } from "@/hooks/useExerciseSettings";
import { useHiddenExercises } from "@/hooks/useHiddenExercises";
import { useWeightUnits } from "@/hooks/useWeightUnits";
import { daysAgo } from "@/lib/dates";
import { exerciseDisplayName, exerciseSubtitle } from "@/lib/exercise-name";
import { libraryExercises } from "@/lib/library";
import { notify } from "@/lib/message-store";
import { exercisePath } from "@/lib/routes";
import { useT } from "@/i18n/useT";

/**
 * An exercise at a glance from the workout, opened by its card's avatar: the
 * muscle map in full, the latest result against the one before with the
 * curve, and its star. It is a sheet over the workout, so closing it leaves
 * you where you were; "Hela övningssidan" goes on to the full page.
 */
export default function ExerciseInfoSheet({
  exerciseId,
  name: fallbackName,
  onClose,
}: {
  /** The exercise shown, or null when the sheet is closed. */
  exerciseId: string | null;
  /** The name the workout holds, for an exercise no longer in the library. */
  name?: string;
  onClose: () => void;
}) {
  const { t } = useT();
  const { state, save } = useData();
  const { bodyWeightKg } = useProfile();
  const { hidden } = useHiddenExercises();
  const { unitFor } = useWeightUnits();
  const { stepFor } = useExerciseSettings();
  const { fieldsFor } = useCardioFields();
  const id = exerciseId ?? "";
  const records = recordList(state.records);
  const exercise = useMemo(
    () =>
      id
        ? libraryExercises(state.records, hidden, unitFor).find(
            (e) => e.id === id,
          )
        : undefined,
    [state.records, hidden, id, unitFor],
  );
  const sessions = useMemo(
    () => (id ? exerciseSessions(records, id) : []),
    [records, id],
  );
  const strength = useMemo(
    () =>
      id
        ? progressFor(records, bodyWeightKg).find((item) => item.id === id)
        : undefined,
    [records, bodyWeightKg, id],
  );
  const cardio = useMemo(
    () =>
      id && !strength
        ? cardioProgressFor(records).find((item) => item.id === id)
        : undefined,
    [records, id, strength],
  );
  const overview = useMemo(
    () => (strength ? exerciseOverview(sessions, bodyWeightKg) : null),
    [strength, sessions, bodyWeightKg],
  );
  const muscles = useMemo(
    () => (id ? exerciseMuscles(state.records, id) : {}),
    [state.records, id],
  );
  const rawName = exercise?.name ?? fallbackName ?? "";
  const name = id ? exerciseDisplayName(id, rawName) : "";
  const subtitle = exercise
    ? exerciseSubtitle({
        id: exercise.id,
        equipment: exercise.equipment,
        category: exercise.category,
        custom: exercise.custom,
        englishName: exercise.name,
      })
    : "";
  const hasMuscles =
    mainMuscles(muscles).length > 0 || helpingMuscles(muscles).length > 0;

  async function toggleFavourite() {
    if (!exercise) return;
    try {
      const change = favouriteChange(state.records, exercise);
      await save(change.id, "exercise", change.payload, change.deleted);
    } catch {
      notify.error(t("exercises.favouriteFailed"));
    }
  }

  return (
    <Sheet
      open={exerciseId !== null}
      onClose={onClose}
      size="full"
      className="exercise-info-sheet"
      title={name}
      description={subtitle || undefined}
      headerAction={
        exercise && (
          <button
            type="button"
            className={"icon-btn" + (exercise.favourite ? " starred" : "")}
            aria-label={t(
              exercise.favourite
                ? "exercises.unfavouriteNamed"
                : "exercises.favouriteNamed",
              { name },
            )}
            aria-pressed={exercise.favourite}
            onClick={() => void toggleFavourite()}
          >
            <Star
              size={22}
              aria-hidden="true"
              fill={exercise.favourite ? "currentColor" : "none"}
            />
          </button>
        )
      }
    >
      {id && (
        <div className="exercise-info">
          {exercise?.note && <p className="row-sub">{exercise.note}</p>}
          {hasMuscles && (
            <section
              className="card exercise-info-muscles"
              aria-labelledby="exercise-info-muscles"
            >
              <h2 id="exercise-info-muscles">{t("muscles.title")}</h2>
              <MuscleDetail muscles={muscles} idPrefix="exercise-info" />
            </section>
          )}
          {overview && (
            <ExerciseOverview
              exerciseId={id}
              name={name}
              overview={overview}
              sessions={sessions}
              records={records}
              today={today()}
              weightUnit={unitFor(id)}
              stepFor={stepFor}
            />
          )}
          {!overview && cardio && (
            <CardioProgressDetail
              item={cardio}
              cutoffDate={daysAgo(30)}
              distanceUnit={fieldsFor(id).distanceUnit}
            />
          )}
          {!sessions.length && (
            <div className="empty-card" role="status">
              <h2>{t("exercise.neverTitle")}</h2>
              <p>{t("exercise.neverText", { name })}</p>
            </div>
          )}
          <Link className="history-link-row" to={exercisePath(id)}>
            <span>{t("exercise.infoFullPage")}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}
    </Sheet>
  );
}
