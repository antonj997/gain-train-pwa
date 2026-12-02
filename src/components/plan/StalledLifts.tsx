import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import ExerciseAvatar from "@/components/items/ExerciseAvatar";
import { useData } from "@/contexts/useData";
import type { Plan, Routine, WorkoutSet } from "@/data/model";
import { labelSet } from "@/data/model";
import { catalogueById } from "@/data/catalogue";
import { mainMuscles, musclesLookup } from "@/data/exercise-muscles";
import { planWeekVolume, routinesById } from "@/data/muscle-volume";
import { currentPlanWeek } from "@/data/plan-status";
import { deloadWeeks } from "@/data/phase";
import { stallNextText, stalledLifts, type StalledLift } from "@/data/plateau";
import type { Muscle } from "@/data/muscles";
import { useExerciseSettings } from "@/hooks/useExerciseSettings";
import { useWeightUnits } from "@/hooks/useWeightUnits";
import { muscleLabel } from "@/lib/catalogue-labels";
import { exerciseDisplayName } from "@/lib/exercise-name";
import { notify } from "@/lib/message-store";
import { formatWeight } from "@/lib/units";
import { formatDecimal, t } from "@/i18n";
import { useT } from "@/i18n/useT";

/** Muscles whose planned sets over 20 can explain a pressing plateau (F4). */
const OVER: readonly Muscle[] = ["chest", "frontDelts", "sideDelts"];

/** Every routine that holds the exercise, its working sets set to a target. */
function withTarget(
  routines: ReadonlyMap<string, Routine>,
  exerciseId: string,
  target: Pick<WorkoutSet, "weight" | "reps">,
) {
  const changed: { id: string; routine: Routine; was: Routine }[] = [];
  for (const [id, routine] of routines) {
    if (!routine.exercises.some((e) => e.exerciseId === exerciseId)) continue;
    changed.push({
      id,
      was: routine,
      routine: {
        ...routine,
        exercises: routine.exercises.map((e) =>
          e.exerciseId !== exerciseId
            ? e
            : {
                ...e,
                sets: e.sets.map((s) =>
                  s.section === "working" && !s.drop
                    ? { ...s, ...target, target: true }
                    : s,
                ),
              },
        ),
      },
    });
  }
  return changed;
}

/**
 * Plan status' "Lyft som står still" (v6 F4): each stalled lift with what
 * to do, step-rounded, and a note when its muscle plans over 20 sets. An
 * action sets the target in the plan's routines, shows "✓ …" and offers
 * Ångra. The footnote says how progression works and when deload comes.
 */
export default function StalledLifts({
  plan,
  today,
}: {
  plan: Plan;
  today: string;
}) {
  useT();
  const { state, save } = useData();
  const { stepFor } = useExerciseSettings();
  const { unitFor } = useWeightUnits();
  const lifts = useMemo(
    () => stalledLifts(state.records, plan, today, stepFor),
    [state.records, plan, today, stepFor],
  );
  const musclesOf = useMemo(
    () => musclesLookup(state.records),
    [state.records],
  );
  const planned = useMemo(
    () =>
      planWeekVolume(
        plan,
        state.records,
        currentPlanWeek(plan, today),
        musclesOf,
      ),
    [plan, state.records, today, musclesOf],
  );
  const routines = useMemo(() => routinesById(state.records), [state.records]);
  const [applied, setApplied] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (!lifts.length) return null;
  const deload = deloadWeeks(plan)[0];

  const run = async (
    key: string,
    done: string,
    lift: StalledLift,
    target: Pick<WorkoutSet, "weight" | "reps">,
  ) => {
    if (busy) return;
    setBusy(true);
    const changed = withTarget(routines, lift.exerciseId, target);
    try {
      for (const c of changed) await save(c.id, "routine", c.routine);
      setApplied((a) => ({ ...a, [key]: done }));
      notify.success(done, {
        undo: {
          run: async () => {
            for (const c of changed) await save(c.id, "routine", c.was);
            setApplied((a) => {
              const next = { ...a };
              delete next[key];
              return next;
            });
          },
          failed: t("muscle.gapUndoFailed"),
        },
      });
    } catch {
      notify.error(t("muscle.coachFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="card status-card stalled-card"
      aria-labelledby="stalled-heading"
    >
      <div className="vol-head">
        <h2 id="stalled-heading">{t("muscle.stallTitle")}</h2>
        <p className="vol-subline">{t("muscle.stallSub")}</p>
      </div>
      <ul className="stalled-list">
        {lifts.map((lift) => {
          const unit = unitFor(lift.exerciseId);
          const set = labelSet(lift.best, false, unit);
          const name = exerciseDisplayName(
            lift.exerciseId,
            catalogueById.get(lift.exerciseId)?.name ?? lift.name,
          );
          const over = mainMuscles(musclesOf(lift.exerciseId)).find(
            (m) => OVER.includes(m) && (planned[m] ?? 0) > 20,
          );
          const step = stepFor(lift.exerciseId);
          const deloadKey = lift.exerciseId + ":deload";
          const repKey = lift.exerciseId + ":rep";
          const plusOne = {
            weight: lift.best.weight,
            reps: (lift.best.reps ?? 0) + 1,
          };
          return (
            <li key={lift.exerciseId} className="stalled-row">
              <ExerciseAvatar exerciseId={lift.exerciseId} />
              <div className="stalled-text">
                <strong>{name}</strong>
                <span className="row-sub">
                  {lift.weeks >= 6
                    ? t("muscle.stallWeeks", { set, count: lift.weeks })
                    : t("muscle.stallSessions", { set, count: lift.sessions })}
                </span>
                {lift.action === "doubleProgression" && (
                  <span className="stalled-next">
                    {stallNextText(lift, unit)}
                  </span>
                )}
                <div className="stalled-actions">
                  {lift.action === "deload10" &&
                    (applied[deloadKey] ? (
                      <span className="coach-done">
                        <Check size={16} aria-hidden="true" />
                        {applied[deloadKey]}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="filter-chip"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            deloadKey,
                            t("muscle.stallDeloadDone", {
                              kg: formatWeight(lift.deloadKg ?? 0, unit),
                              step: formatDecimal(step),
                            }),
                            lift,
                            {
                              weight: lift.deloadKg ?? null,
                              reps: lift.best.reps,
                            },
                          )
                        }
                      >
                        {t("muscle.stallDeload")}
                      </button>
                    ))}
                  {lift.action === "doubleProgression" &&
                    (applied[repKey] ? (
                      <span className="coach-done">
                        <Check size={16} aria-hidden="true" />
                        {applied[repKey]}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="filter-chip"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            repKey,
                            t("muscle.stallOneRepDone", {
                              set: labelSet(
                                { ...lift.best, ...plusOne },
                                false,
                                unit,
                              ),
                            }),
                            lift,
                            plusOne,
                          )
                        }
                      >
                        {t("muscle.stallOneRep")}
                      </button>
                    ))}
                </div>
                {over && (
                  <span className="row-sub">
                    {t("muscle.stallOver", {
                      muscle: muscleLabel(over),
                      sets: formatDecimal(planned[over] ?? 0),
                    })}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="vol-foot">
        {t("muscle.stallFoot")}
        {deload ? " " + t("muscle.stallFootDeload", { week: deload }) : ""}
      </p>
    </section>
  );
}
