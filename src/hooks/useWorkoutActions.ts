import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { routineFromWorkout } from "@/lib/routine-library";
import { notify, offerUndo } from "@/lib/message-store";
import { useData } from "@/contexts/useData";
import type { Workout } from "@/data/model";
import { errorMessage } from "@/lib/errors";
import { requestPersistenceOnce } from "@/lib/persistence";
import { historyPath } from "@/lib/routes";
import { RESUME_SCOPE } from "@/lib/messages";
import { workoutTitle } from "@/lib/workout-name";
import { finishWorkout } from "@/lib/workout-editor";
import { customCategories } from "@/data/selectors";
import type { useRestTimer } from "@/hooks/useRestTimer";
import type { useWorkoutAutosave } from "@/hooks/useWorkoutAutosave";
import { t } from "@/i18n";

/**
 * Finishing (or saving an edit) and abandoning a workout. Both lock the editor
 * so no keystroke saves underneath; `busy` disables its buttons meanwhile.
 */
export function useWorkoutActions(
  id: string,
  autosave: ReturnType<typeof useWorkoutAutosave>,
  rest: ReturnType<typeof useRestTimer>,
) {
  const { state, save, deleteRecord, restoreWorkout } = useData();
  const navigate = useNavigate();
  const { workout: w, editing, setError } = autosave;
  const [busy, setBusy] = useState(false);
  const actionLocked = useRef(false);
  /** Runs the action with the editor locked; true when it went through. */
  const runLocked = async (
    action: () => Promise<void>,
    failure: string,
  ): Promise<boolean> => {
    // A ref, not `busy`: a double tap arrives before the re-render disables buttons.
    if (actionLocked.current) return false;
    actionLocked.current = true;
    autosave.lock();
    setBusy(true);
    try {
      await action();
      return true;
    } catch (cause) {
      setError(errorMessage(cause, t("actions.saveFailed")));
      notify.error(failure);
      return false;
    } finally {
      actionLocked.current = false;
      autosave.unlock();
      setBusy(false);
    }
  };
  /**
   * Finishes the workout, or saves an edit, and optionally keeps it as a
   * routine. With `stay` (v6 B9: the reward comes first) it neither says
   * so nor leaves; the workout screen shows the reward.
   */
  const complete = (
    saveAsRoutine: boolean,
    { stay = false }: { stay?: boolean } = {},
  ) =>
    runLocked(
      async () => {
        const next = finishWorkout(
          w,
          Date.now(),
          customCategories(state.records),
        );
        await autosave.saveNow(next);
        rest.skip();
        if (!editing) requestPersistenceOnce();
        if (saveAsRoutine) {
          try {
            // Exercises and sets only: a routine keeps no weights or reps.
            await save(
              crypto.randomUUID(),
              "routine",
              routineFromWorkout(next),
            );
          } catch {
            notify.error(t("actions.routineFailed"));
          }
        }
        if (stay) return;
        notify.success(
          editing ? t("actions.changesSaved") : t("actions.workoutSaved"),
        );
        navigate(historyPath(id));
      },
      editing ? t("actions.changesFailed") : t("actions.finishFailed"),
    );
  /** The receipt's undo: the finished workout runs again, nothing lost. */
  const reopen = (update: (workout: Workout) => Workout) =>
    runLocked(() => autosave.reopen(update), t("receipt.undoFailed"));
  const abandon = () =>
    runLocked(async () => {
      await autosave.flush();
      // Leave first: deleting re-renders this route, which would flash
      // "Workout not found" before the navigation.
      navigate("/", { replace: true });
      try {
        await deleteRecord(id);
      } catch (cause) {
        notify.error(errorMessage(cause, t("actions.abandonFailed")));
        return;
      }
      rest.skip();
      // Train's resume card was its place: the Undo waits there (v6 B9:
      // "Passet slängt").
      offerUndo({
        scope: RESUME_SCOPE,
        index: 0,
        text: t("finish.discarded"),
        undo: () => restoreWorkout(id),
        failed: t("home.restoreFailed"),
      });
    }, t("actions.abandonRetry"));
  /**
   * Finish on a workout with no checked set: nothing to save, so it is gone
   * at once, like a deleted one, and Train says so on its status line. No
   * Undo: there is nothing in it to get back.
   */
  const discardEmpty = () =>
    runLocked(async () => {
      await autosave.flush();
      navigate("/", { replace: true });
      try {
        await deleteRecord(id);
      } catch (cause) {
        notify.error(errorMessage(cause, t("actions.abandonFailed")));
        return;
      }
      rest.skip();
      notify(t("workout.emptyDiscarded"), { key: "empty-discarded" });
    }, t("actions.abandonRetry"));
  /**
   * v6 B9, nothing checked: "Spara som rutin och avsluta". The exercises
   * become a routine (no weights, routineFromWorkout), the workout goes, and
   * Train says so with Ångra, which brings the workout back and removes the
   * routine.
   */
  const saveRoutineAndEnd = () =>
    runLocked(async () => {
      await autosave.flush();
      const routineId = crypto.randomUUID();
      const routine = routineFromWorkout(w);
      try {
        await save(routineId, "routine", routine);
      } catch {
        notify.error(t("finish.routineFailed"));
        throw new Error(t("finish.routineFailed"));
      }
      navigate("/", { replace: true });
      try {
        await deleteRecord(id);
      } catch (cause) {
        notify.error(errorMessage(cause, t("actions.abandonFailed")));
        return;
      }
      rest.skip();
      notify.success(t("finish.routineSaved", { name: routine.name }), {
        undo: {
          run: async () => {
            await restoreWorkout(id);
            await deleteRecord(routineId);
          },
          failed: t("home.restoreFailed"),
        },
      });
    }, t("finish.routineFailed"));
  return { busy, complete, reopen, abandon, discardEmpty, saveRoutineAndEnd };
}
