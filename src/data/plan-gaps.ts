// Movement patterns a plan's week leaves out (v6 F1 "Planerad vecka", F2's
// warning): pulling and the hip hinge, and the main muscles with 0 planned
// sets, with one or two actions that fill the gap. Pure, so it is tested
// (tests/plan-gaps.test.ts).
import type { Exercise, Plan, Routine } from "./model";
import { newSet } from "./model";
import { JUDGED_MUSCLES, MUSCLE_GROUP, type Muscle } from "./muscles";
import { catalogueById } from "./catalogue";
import { musclesLookup, type MusclesOf } from "./exercise-muscles";
import type { MuscleSets } from "./muscle-map";
import { REST, typeCell } from "./plans";
import { muscleLabel } from "../lib/catalogue-labels";
import { weekdayNames } from "../lib/dates";
import { currentLocale, t } from "../i18n";

export type PlanGaps = {
  /** No pulling: lats and the upper back plan 0. */
  pull: boolean;
  /** No hip hinge: the hamstrings plan 0. */
  hinge: boolean;
  /** Main muscles to name as planning 0 sets, in JUDGED_MUSCLES order. */
  zero: Muscle[];
  /** The glutes are trained (squats, lunges) but the hamstrings are not. */
  gluteNoHams: boolean;
};

/** The muscles a missing pattern names: pulling's prime movers and the hinge's. */
const PATTERN_MUSCLES = {
  pull: ["lats", "biceps"],
  hinge: ["hamstrings"],
} as const satisfies Record<string, readonly Muscle[]>;

const planned = (sets: MuscleSets, muscle: Muscle) => sets[muscle] ?? 0;

/**
 * The gaps in a planned week, or null when there are none. The muscle list
 * names the prime movers of a missing pattern (lats and biceps for pulling,
 * the hamstrings for the hinge) and the first main muscle of any group that
 * plans nothing at all, so it stays short.
 */
export function planGaps(sets: MuscleSets): PlanGaps | null {
  const pull = planned(sets, "lats") === 0 && planned(sets, "upperBack") === 0;
  const hinge = planned(sets, "hamstrings") === 0;
  const groupEmpty = new Set(
    JUDGED_MUSCLES.filter((m) =>
      JUDGED_MUSCLES.filter((o) => MUSCLE_GROUP[o] === MUSCLE_GROUP[m]).every(
        (o) => planned(sets, o) === 0,
      ),
    ).map((m) => MUSCLE_GROUP[m]),
  );
  const named = new Set<Muscle>([
    ...(pull ? PATTERN_MUSCLES.pull : []),
    ...(hinge ? PATTERN_MUSCLES.hinge : []),
  ]);
  const zero: Muscle[] = [];
  const groupsNamed = new Set<string>();
  for (const muscle of JUDGED_MUSCLES) {
    if (planned(sets, muscle) > 0) continue;
    const group = MUSCLE_GROUP[muscle];
    if (
      named.has(muscle) ||
      (groupEmpty.has(group) && !groupsNamed.has(group))
    ) {
      zero.push(muscle);
      groupsNamed.add(group);
    }
  }
  const gluteNoHams = planned(sets, "glutes") > 0 && hinge;
  if (!pull && !hinge && !zero.length) return null;
  return { pull, hinge, zero, gluteNoHams };
}

/** "Breda ryggmuskeln, biceps och baksida lår": the first name as it is, the rest lower-cased. */
export function gapMuscleText(muscles: readonly Muscle[]) {
  return new Intl.ListFormat(currentLocale(), {
    style: "long",
    type: "conjunction",
  }).format(
    muscles.map((m, i) =>
      i ? muscleLabel(m).toLocaleLowerCase() : muscleLabel(m),
    ),
  );
}

/** A routine as changed by an action: its id and the new payload. */
export type ChangedRoutine = { id: string; routine: Routine };

export type GapAction = {
  id: "hinge" | "pull";
  label: string;
  /** Shown as "✓ {done}" in place of the action once it is applied. */
  done: string;
  apply(): { plan: Plan; routines: ChangedRoutine[] };
};

/** A catalogue exercise with `sets` empty working sets, ready for a routine. */
export function routineExercise(
  exerciseId: string,
  sets: number,
  repRange?: { min: number; max: number },
): Exercise {
  const name = catalogueById.get(exerciseId)?.name ?? exerciseId;
  return {
    id: crypto.randomUUID(),
    exerciseId,
    name,
    sets: Array.from({ length: sets }, () => newSet()),
    ...(repRange ? { repRange } : {}),
  };
}

/** A routine with exercises added at the end. */
export const withExercises = (
  routine: Routine,
  ...exercises: Exercise[]
): Routine => ({ ...routine, exercises: [...routine.exercises, ...exercises] });

const LOWER = new Set<Muscle>(["quads", "hamstrings", "glutes", "calves"]);
const isLowerBody = (routine: Routine, musclesOf: MusclesOf) =>
  routine.exercises.some((e) => {
    const muscles = musclesOf(e.exerciseId);
    return [...LOWER].some((m) => muscles[m] === 1);
  });

/** The plan's routine days in order: each template row, Monday first. */
function routineDays(
  plan: Pick<Plan, "template">,
  routines: ReadonlyMap<string, Routine>,
) {
  const ids: string[] = [];
  for (const row of plan.template)
    for (const cell of row)
      if (cell && routines.has(cell) && !ids.includes(cell)) ids.push(cell);
  return ids;
}

export const RDL_ID = "builtin:romanian-deadlift";
export const ROW_ID = "builtin:seated-cable-row";

/**
 * One or two actions for the gaps (F1):
 * - hinge: Romanian Deadlift, 3 sets of 8–10, in the routine of the plan's
 *   first lower-body day;
 * - pull: a pull day (`type:pull`) on the first free weekday of the week, or
 *   with no free day, 3 sets of Seated Cable Row in the first routine.
 * Applying returns a new plan and the changed routines; nothing is saved.
 */
export function gapActions(
  plan: Plan,
  routines: ReadonlyMap<string, Routine>,
  gaps: PlanGaps,
  musclesOf: MusclesOf = musclesLookup([]),
): GapAction[] {
  const actions: GapAction[] = [];
  const days = routineDays(plan, routines);
  if (gaps.hinge) {
    const id = days.find((d) => isLowerBody(routines.get(d)!, musclesOf));
    if (id) {
      const routine = routines.get(id)!;
      actions.push({
        id: "hinge",
        label: t("muscle.gapAddRdl", { routine: routine.name }),
        done: t("muscle.gapAddedRdl", { routine: routine.name }),
        apply: () => ({
          plan,
          routines: [
            {
              id,
              routine: withExercises(
                routine,
                routineExercise(RDL_ID, 3, { min: 8, max: 10 }),
              ),
            },
          ],
        }),
      });
    }
  }
  if (gaps.pull) {
    const first = plan.template[0] ?? [];
    const free = first.findIndex((cell) => !cell || cell === REST);
    if (free >= 0) {
      const day = weekdayNames("long")[free].toLocaleLowerCase();
      actions.push({
        id: "pull",
        label: t("muscle.gapAddPullDay", { day }),
        done: t("muscle.gapAddedPullDay", { day }),
        apply: () => ({
          plan: {
            ...plan,
            template: plan.template.map((row) =>
              row.map((cell, i) =>
                i === free && (!cell || cell === REST)
                  ? typeCell("pull")
                  : cell,
              ),
            ),
          },
          routines: [],
        }),
      });
    } else if (days.length) {
      const id = days[0];
      const routine = routines.get(id)!;
      actions.push({
        id: "pull",
        label: t("muscle.gapAddRow", { routine: routine.name }),
        done: t("muscle.gapAddedRow", { routine: routine.name }),
        apply: () => ({
          plan,
          routines: [
            { id, routine: withExercises(routine, routineExercise(ROW_ID, 3)) },
          ],
        }),
      });
    }
  }
  return actions;
}
