// What Framsteg's muscle map says about the week: the one-line conclusion, the
// muscle it opens on and how a muscle stands against 10–20 sets.
import type { MuscleSets } from "@/data/muscle-map";
import { WEEKLY_SET_GUIDE, type MuscleGroup } from "@/data/muscle-sets";
import { toHalfSet } from "@/data/plan-status";
import {
  JUDGED_MUSCLES,
  VOLUME_GROUPS,
  isJudged,
  type Muscle,
} from "@/data/muscles";
import { muscleAnatomy } from "@/lib/catalogue-labels";
import { formatDecimal, t } from "@/i18n";

const num = (value: number) => formatDecimal(toHalfSet(value));

/** The muscle with the fewest sets, the first of several with as few. */
const fewest = (muscles: readonly Muscle[], sets: MuscleSets) =>
  muscles.reduce((low, m) => ((sets[m] ?? 0) < (sets[low] ?? 0) ? m : low));

/** The muscle the map opens on: the main muscle with the fewest sets. */
export const weakestMuscle = (sets: MuscleSets) => fewest(JUDGED_MUSCLES, sets);

/** The muscle a group's button chooses: its weakest main one (the core has none). */
export function groupMuscle(group: MuscleGroup, sets: MuscleSets): Muscle {
  const { main, minor } = VOLUME_GROUPS.find((g) => g.group === group)!;
  return fewest(main.length ? main : minor, sets);
}

/**
 * The week in one line. It says what is so far and no more: on a Monday every
 * muscle is short, which is no reason to say that anything lags.
 */
export function weekConclusion(sets: MuscleSets) {
  const { min } = WEEKLY_SET_GUIDE;
  const all = JUDGED_MUSCLES.length;
  const none = JUDGED_MUSCLES.filter((m) => !sets[m]).length;
  if (none === all) return t("muscle.weekNone");
  if (none > 1) return t("muscle.weekZero", { none, all });
  const muscle = weakestMuscle(sets);
  const done = sets[muscle] ?? 0;
  if (done >= min) return t("muscle.weekAll", { all, min });
  return t("muscle.weekLeast", {
    muscle: muscleAnatomy(muscle),
    sets: num(done),
    min,
  });
}

/** How a muscle stands against 10–20: "7 set kvar till riktmärket 10–20". */
export function muscleStanding(muscle: Muscle, done: number) {
  const { min, max } = WEEKLY_SET_GUIDE;
  if (!isJudged(muscle)) return t("muscle.standingMinor", { min, max });
  if (done < min)
    return t("muscle.standingLeft", { sets: num(min - done), min, max });
  return t(done > max ? "muscle.standingOver" : "muscle.standingIn", {
    min,
    max,
  });
}

/** A tap on a shape: its first muscle, then the next when tapped again. */
export const nextMuscle = (muscles: readonly Muscle[], now: Muscle) =>
  muscles[(muscles.indexOf(now) + 1) % muscles.length];
