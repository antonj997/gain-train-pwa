// The coach box on plan status' volume card (v6 F3): at most two concrete
// actions for this week, each a sentence and a link that adds sets to a
// routine. Pure, so it is tested (tests/coach.test.ts).
import type { Plan, Routine } from "./model";
import { JUDGED_MUSCLES, type Muscle } from "./muscles";
import type { MusclesOf } from "./exercise-muscles";
import type { GroupRow } from "./muscle-volume";
import { planDay } from "./plans";
import {
  ROW_ID,
  RDL_ID,
  routineExercise,
  withExercises,
  type ChangedRoutine,
} from "./plan-gaps";
import { categoryLabel, muscleLabel } from "../lib/catalogue-labels";
import { exerciseDisplayName } from "../lib/exercise-name";
import { catalogueById } from "./catalogue";
import { localizedDate, shiftDate, weekStart } from "../lib/dates";
import { currentLocale, t, type MessageKey } from "../i18n";

export type CoachSuggestion = {
  id: string;
  /** The bold sentence: "Baksida lår 0 av 10, i dag Benpass". */
  text: string;
  /** The link: "Lägg till rumänsk marklyft och lårcurl i dag". */
  action: string;
  /** Shown as "✓ {done}" once applied: "Tillagt i dagens Benpass". */
  done: string;
  /** The changed routines; nothing is saved here. */
  apply(): ChangedRoutine[];
};

const LOWER = new Set<Muscle>(["quads", "hamstrings", "glutes", "calves"]);
const PULL = new Set<Muscle>(["lats", "upperBack"]);

/** What to add for a muscle that gets nothing this week: catalogue exercises, 3 sets each. */
const FILL: Partial<
  Record<Muscle, { ids: string[]; range?: [number, number]; say?: MessageKey }>
> = {
  hamstrings: {
    ids: [RDL_ID, "builtin:lying-leg-curl"],
    range: [8, 10],
    say: "muscle.coachHams",
  },
  glutes: { ids: ["builtin:hip-thrust"], range: [8, 12] },
  quads: { ids: ["builtin:leg-press"], range: [8, 12] },
  calves: { ids: ["builtin:standing-calf-raise"], range: [10, 15] },
  chest: { ids: ["builtin:bench-press"], range: [6, 10] },
  frontDelts: { ids: ["builtin:overhead-press"], range: [6, 10] },
  sideDelts: { ids: ["builtin:lateral-raise"], range: [10, 15] },
  rearDelts: { ids: ["builtin:face-pull"], range: [12, 15] },
  biceps: { ids: ["builtin:barbell-curl"], range: [8, 12] },
  triceps: { ids: ["builtin:triceps-pushdown"], range: [10, 12] },
};

const list = (items: string[]) =>
  new Intl.ListFormat(currentLocale(), {
    style: "long",
    type: "conjunction",
  }).format(items);
const shortName = (id: string) =>
  exerciseDisplayName(
    id,
    catalogueById.get(id)?.name ?? id,
  ).toLocaleLowerCase();
const lower = (text: string) => text.toLocaleLowerCase();
/** A day's long name, as Swedish writes it in a sentence: "lördag". */
const dayName = (date: string) =>
  lower(localizedDate(date, { weekday: "long" }));

/**
 * At most two suggestions (F3), from the week's volume rows:
 * 1. A main muscle with 0 done and 0 planned this week that today's planned
 *    routine (not yet done) could train, the lower body on a lower-body day:
 *    add its exercises, 3 sets each, to today's routine.
 * 2. No pulling (lats and the upper back 0 done and 0 planned): add 3 sets of
 *    seated cable row to the routine of the next planned day this week.
 */
export function coachSuggestions({
  rows,
  plan,
  today,
  routines,
  doneToday,
  musclesOf,
}: {
  rows: readonly GroupRow[];
  plan: Pick<
    Plan,
    "startDate" | "endDate" | "cycleWeeks" | "template" | "overrides"
  >;
  today: string;
  routines: ReadonlyMap<string, Routine>;
  /** Whether a workout is already done today: then today is no longer open. */
  doneToday: boolean;
  musclesOf: MusclesOf;
}): CoachSuggestion[] {
  const out: CoachSuggestion[] = [];
  const muscle = new Map(
    rows.flatMap((r) => r.muscles).map((m) => [m.muscle, m] as const),
  );
  const empty = (m: Muscle) =>
    (muscle.get(m)?.done ?? 0) === 0 && (muscle.get(m)?.plan ?? 0) === 0;
  const routineOn = (date: string) => {
    if (date < plan.startDate || date > plan.endDate) return null;
    const cell = planDay(plan, date).cell;
    const routine = cell ? routines.get(cell) : undefined;
    return cell && routine ? { id: cell, routine } : null;
  };

  const todays = doneToday ? null : routineOn(today);
  if (todays) {
    const lowerDay = todays.routine.exercises.some((e) =>
      [...LOWER].some((m) => musclesOf(e.exerciseId)[m] === 1),
    );
    const target = JUDGED_MUSCLES.find(
      (m) => !PULL.has(m) && FILL[m] && LOWER.has(m) === lowerDay && empty(m),
    );
    if (target) {
      const fill = FILL[target]!;
      const name = todays.routine.name;
      out.push({
        id: "today",
        text: t("muscle.coachToday", {
          muscle: muscleLabel(target),
          routine: name,
        }),
        action: t("muscle.coachAddToday", {
          exercises: fill.say ? t(fill.say) : list(fill.ids.map(shortName)),
        }),
        done: t("muscle.coachDoneToday", { routine: name }),
        apply: () => [
          {
            id: todays.id,
            routine: withExercises(
              todays.routine,
              ...fill.ids.map((id) =>
                routineExercise(
                  id,
                  3,
                  fill.range
                    ? { min: fill.range[0], max: fill.range[1] }
                    : undefined,
                ),
              ),
            ),
          },
        ],
      });
    }
  }

  if ([...PULL].every(empty)) {
    const sunday = shiftDate(weekStart(today), 6);
    let next: { date: string; id: string; routine: Routine } | null = null;
    for (
      let date = shiftDate(today, 1);
      date <= sunday;
      date = shiftDate(date, 1)
    ) {
      const found = routineOn(date);
      if (found) {
        next = { date, ...found };
        break;
      }
    }
    if (next) {
      const { date, id, routine } = next;
      const groups = [categoryLabel("Back")];
      if (empty("biceps")) groups.push(lower(muscleLabel("biceps")));
      const day = dayName(date);
      out.push({
        id: "pull",
        text: t("muscle.coachPull", { groups: list(groups) }),
        action: t("muscle.coachAddRow", { day }),
        done: t("muscle.coachDoneDay", {
          day,
          routine: routine.name,
        }),
        apply: () => [
          {
            id,
            routine: withExercises(
              routine,
              routineExercise(ROW_ID, 3, { min: 8, max: 12 }),
            ),
          },
        ],
      });
    }
  }
  return out.slice(0, 2);
}
