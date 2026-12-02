// v6 §D13: a sport is an exercise in category "Sport", built in or your own,
// that logs one cardio set. Pure, so it is tested (tests/sport.test.ts).
import { catalogue } from "../data/catalogue";
import { knownMuscles, type ExerciseMuscles } from "../data/muscles";
import type { CustomExercise } from "../data/model";
import {
  CARDIO_METRICS,
  SPORT_METRICS,
  type CardioFields,
  type CardioMetric,
  type DistanceUnit,
} from "./cardio";
import { derivedCategories } from "./custom-exercise";
import { MUSCLE_GROUPS } from "../data/muscle-sets";

/** The category a sport is stored with. */
export const SPORT_CATEGORY = "Sport";

/** Whether an exercise (a catalogue row or your own payload) is a sport. */
export const isSport = (entry: { category?: string | null }): boolean =>
  entry.category === SPORT_CATEGORY;

/** The standard sports' ids, in catalogue order. */
export const SPORT_IDS: readonly string[] = catalogue
  .filter(isSport)
  .map((e) => e.id);

/** The icons your own sport can choose (§S "Ikon": Sport | Hjärta). */
export const SPORT_ICONS = ["sport", "heart"] as const;
export type SportIcon = (typeof SPORT_ICONS)[number];

/**
 * Every muscle group a sport's muscles sit in, in MUSCLE_GROUPS order, so
 * the chips and search find it under them too; its main category stays
 * Sport (§D13 "Your own sport").
 */
function sportGroups(muscles: ExerciseMuscles): string[] {
  const { category, categories } = derivedCategories(muscles);
  if (category === "Other") return [];
  const groups: readonly string[] = MUSCLE_GROUPS;
  return [category, ...categories].sort(
    (a, b) => groups.indexOf(a) - groups.indexOf(b),
  );
}

/** Your own sport's draft after its muscles changed: still a Sport. */
export function withSportCategory(data: CustomExercise): CustomExercise {
  const groups = sportGroups(knownMuscles(data.muscles));
  const { categories: _old, ...rest } = data;
  return {
    ...rest,
    category: SPORT_CATEGORY,
    measure: "cardio",
    ...(groups.length ? { categories: groups } : {}),
  };
}

/** A sport's fields as saved: time always, then distance, calories, pulse. */
export function sportCardioFields(
  fields: readonly CardioMetric[],
  distanceUnit: DistanceUnit = "km",
): CardioFields {
  const chosen = new Set<CardioMetric>(fields);
  return {
    fields: CARDIO_METRICS.filter(
      (m) =>
        m === "time" ||
        ((SPORT_METRICS as readonly string[]).includes(m) && chosen.has(m)),
    ),
    distanceUnit,
  };
}

/**
 * Your own sport (§S): a custom exercise in category Sport that logs cardio,
 * with its muscles, its icon and, for the library's `cardioFields[id]`, its
 * fields (time always).
 */
export function newSportPayload({
  name,
  fields,
  muscles,
  icon,
  note = "",
  distanceUnit,
}: {
  name: string;
  fields: readonly CardioMetric[];
  muscles: ExerciseMuscles;
  icon: SportIcon;
  note?: string;
  distanceUnit?: DistanceUnit;
}): { payload: CustomExercise; cardioFields: CardioFields } {
  const chosen = knownMuscles(muscles);
  const payload = withSportCategory({
    name: name.trim(),
    category: SPORT_CATEGORY,
    note,
    favourite: false,
    measure: "cardio",
    icon,
    ...(Object.keys(chosen).length ? { muscles: chosen } : {}),
  });
  return { payload, cardioFields: sportCardioFields(fields, distanceUnit) };
}
