import { useMemo, useRef } from "react";
import { notify } from "@/lib/message-store";
import { useAuth } from "@/contexts/useAuth";
import { useData } from "@/contexts/useData";
import { useStableCallback } from "@/hooks/useStableCallback";
import { libraryOf } from "@/data/exercises";
import { equipmentLookup } from "@/data/progression";
import {
  askRirOf,
  exerciseNote,
  restOf,
  weightStepOf,
  withExerciseNote,
  withAskRir,
  withRest,
  withWeightStep,
} from "@/lib/exercise-settings";
import { t } from "@/i18n";

/**
 * Each exercise's own settings from the synced library (v6 §D5): its note,
 * weight step, rest time and RIR choice, with its equipment for the step's default, and
 * ways to change them. The lookups keep their identity until a setting
 * changes, so memoised cards skip renders.
 */
export function useExerciseSettings() {
  const { state, saveLibrary } = useData();
  const { account } = useAuth();
  const library = useMemo(
    () => libraryOf(state.records, account),
    [state.records, account],
  );
  const latest = useRef(library);
  latest.current = library;
  // The records change with every autosave; the settings rarely do.
  const key = useMemo(
    () =>
      JSON.stringify([
        library.exerciseNotes ?? {},
        library.weightSteps ?? {},
        library.restSeconds ?? {},
        library.askRir ?? {},
      ]),
    [library],
  );
  // Equipment comes from the catalogue or your own exercises.
  const customKey = useMemo(
    () =>
      Object.values(state.records)
        .filter((r) => r.kind === "exercise")
        .map(
          (r) =>
            `${r.id}:${r.deleted ? "" : ((r.payload as { equipment?: string }).equipment ?? "")}`,
        )
        .join("|"),
    [state.records],
  );
  const equipmentFor = useMemo(
    () => equipmentLookup(state.records),
    // customKey stands in for the records it summarises.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customKey],
  );
  const lookups = useMemo(() => {
    const [exerciseNotes, weightSteps, restSeconds, askRir] = JSON.parse(
      key,
    ) as [
      Record<string, string>,
      Record<string, number>,
      Record<string, number>,
      Record<string, boolean>,
    ];
    const settings = { exerciseNotes, weightSteps, restSeconds, askRir };
    return {
      noteFor: (exerciseId: string) => exerciseNote(settings, exerciseId),
      stepFor: (exerciseId: string) =>
        weightStepOf(settings, exerciseId, equipmentFor(exerciseId)),
      /** The exercise's own rest (0 = off), or undefined: it follows the preference. */
      restFor: (exerciseId: string) => restOf(settings, exerciseId),
      /** Whether the pad asks for the exercise's RIR; `fallback` is Settings'. */
      askRirFor: (exerciseId: string, fallback: boolean) =>
        askRirOf(settings, exerciseId, fallback),
    };
  }, [key, equipmentFor]);
  const save = (next: ReturnType<typeof libraryOf>) =>
    saveLibrary(next).catch(() => notify.error(t("exercise.saveFailed")));
  const setNote = useStableCallback((exerciseId: string, text: string) => {
    if (exerciseNote(latest.current, exerciseId) === text.trim()) return;
    void save(withExerciseNote(latest.current, exerciseId, text));
  });
  const setStep = useStableCallback(
    (exerciseId: string, step: number | null) =>
      void save(
        withWeightStep(
          latest.current,
          exerciseId,
          step,
          equipmentFor(exerciseId),
        ),
      ),
  );
  const setRest = useStableCallback(
    (exerciseId: string, seconds: number | null) =>
      void save(withRest(latest.current, exerciseId, seconds)),
  );
  const setAskRir = useStableCallback(
    (exerciseId: string, on: boolean, fallback: boolean) =>
      void save(withAskRir(latest.current, exerciseId, on, fallback)),
  );
  // The same object until a setting changes: callbacks built on it keep theirs.
  return useMemo(
    () => ({ ...lookups, equipmentFor, setNote, setStep, setRest, setAskRir }),
    [lookups, equipmentFor, setNote, setStep, setRest, setAskRir],
  );
}
