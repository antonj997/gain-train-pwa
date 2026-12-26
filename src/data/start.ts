import {
  type Exercise,
  type RecordDoc,
  type RoutineRecord,
  type Workout,
  newSet,
  repeatExercises,
  today,
} from "./model";
import { previousResult } from "./workouts";
import { completedWorkouts } from "./selectors";
import { activePlans } from "./plans";
import { applyPlanStart, planStartFor } from "./phase";
import { equipmentLookup } from "./progression";
import { autoWorkoutName } from "../lib/workout-name";
import { startValues } from "../lib/routine-targets";

/**
 * A routine's exercises as a new workout fills them: each set with a target's
 * typed values, else last time's result, else the routine's older values
 * (startValues in routine-targets.ts). With `until`, only workouts up to that
 * date count as last time.
 */
export function suggestedExercises(
  items: Exercise[],
  records: RecordDoc[],
  until?: string,
) {
  const history = completedWorkouts(records).filter(
    (r) => !until || r.payload.date <= until,
  );
  return repeatExercises(items).map((ex, exerciseIndex) => {
    // The routine's own sets: a new set does not carry the target flag.
    const planned = items[exerciseIndex].sets;
    const lastSession = history.find((r) =>
      r.payload.exercises.some(
        (e) => e.exerciseId === ex.exerciseId && e.sets.some((s) => s.done),
      ),
    );
    const prior = lastSession
      ? lastSession.payload.exercises
          .filter((e) => e.exerciseId === ex.exerciseId)
          .flatMap((e) => e.sets)
      : [];
    return {
      ...ex,
      sets: ex.sets.map((set, index) => {
        const previous = lastSession
          ? previousResult(prior, ex.sets, index)
          : undefined;
        return newSet({ ...set, ...startValues(planned[index], previous) });
      }),
    };
  });
}

/**
 * A routine's exercises with the plan of `date` applied: the phase's planned
 * weights for progressed lifts and, in a deload week, fewer and lighter sets.
 * Without an active plan, or when the plan changes nothing, the exercises as
 * they are and no mark.
 */
export function withPlan(
  exercises: Exercise[],
  records: RecordDoc[],
  date: string,
): { exercises: Exercise[]; plan?: Workout["plan"] } {
  const plan = activePlans(records).find(
    (p) => !p.paused && p.startDate <= date && date <= p.endDate,
  );
  if (!plan) return { exercises };
  const equipmentOf = equipmentLookup(records);
  const start = planStartFor(plan, date, equipmentOf);
  if (!start || (!start.deload && !start.loads.size)) return { exercises };
  const applied = applyPlanStart(exercises, start, equipmentOf);
  return applied.mark.deload || applied.mark.loads
    ? { exercises: applied.exercises, plan: applied.mark }
    : { exercises };
}

/**
 * A new draft: blank, or from a routine with the last results suggested and,
 * inside a plan's phase, the plan's weights. `past` logs an earlier session,
 * so no timer starts and no plan applies (its date is chosen afterwards).
 *
 * `date` is the day chosen in Train's week strip. An earlier day gives a
 * workout on that date, without a timer, with that day's plan and what was
 * lifted up to then. A day ahead starts today: a workout cannot be saved on a
 * date to come (`assertNotFuture`).
 */
export function newWorkout(
  records: RecordDoc[],
  {
    routine,
    past = false,
    date: chosen,
  }: { routine?: RoutineRecord; past?: boolean; date?: string } = {},
  now = Date.now(),
): Workout {
  const current = today();
  const earlier = chosen !== undefined && chosen < current;
  const date = earlier ? chosen : current;
  const suggested = routine
    ? suggestedExercises(
        routine.payload.exercises,
        records,
        earlier ? date : undefined,
      )
    : [];
  const planned =
    routine && !past
      ? withPlan(suggested, records, date)
      : { exercises: suggested };
  return {
    routineId: routine?.id,
    name: autoWorkoutName(
      { name: "", exercises: [] },
      { routine: routine?.payload.name },
    ),
    date,
    duration: null,
    startedAt: past || earlier ? null : now,
    createdAt: now,
    status: "draft",
    exercises: planned.exercises,
    ...(planned.plan ? { plan: planned.plan } : {}),
  };
}
