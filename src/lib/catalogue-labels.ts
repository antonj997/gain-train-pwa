import { t, type MessageKey } from "../i18n";
import type { Muscle, MuscleLevel } from "../data/muscles";

// Categories and equipment are stored in English (records and the shared
// library refer to them); only their labels follow the chosen language.
const CATEGORY_KEYS: Record<string, MessageKey> = {
  Chest: "category.Chest",
  Back: "category.Back",
  Shoulders: "category.Shoulders",
  Arms: "category.Arms",
  Legs: "category.Legs",
  Glutes: "category.Glutes",
  Core: "category.Core",
  Cardio: "category.Cardio",
  Sport: "category.Sport",
  "Full body": "category.FullBody",
  Other: "category.Other",
};
const EQUIPMENT_KEYS: Record<string, MessageKey> = {
  barbell: "equipment.barbell",
  dumbbell: "equipment.dumbbell",
  machine: "equipment.machine",
  cable: "equipment.cable",
  bodyweight: "equipment.bodyweight",
  kettlebell: "equipment.kettlebell",
  band: "equipment.band",
  smith: "equipment.smith",
  "cardio machine": "equipment.cardioMachine",
  sport: "equipment.sport",
};

/** A category's name to show ("Legs", "Ben"); an unknown one as stored. */
export const categoryLabel = (category: string) =>
  CATEGORY_KEYS[category] ? t(CATEGORY_KEYS[category]) : category;

/** An equipment type's name to show ("barbell", "skivstång"); an unknown one as stored. */
export const equipmentLabel = (equipment: string) =>
  EQUIPMENT_KEYS[equipment] ? t(EQUIPMENT_KEYS[equipment]) : equipment;

/**
 * The main category, then the others it also trains: "Back · Legs, Glutes".
 * The muted line it goes in keeps the main one first.
 */
export function categoryText(category: string, others: readonly string[] = []) {
  const rest = others.filter((c) => c !== category).map(categoryLabel);
  return rest.length
    ? `${categoryLabel(category)} · ${rest.join(", ")}`
    : categoryLabel(category);
}

/** A muscle's name to show ("Quads", "Framsida lår"). The type check makes sure every id has one. */
export const muscleLabel = (muscle: Muscle) => t(`muscleName.${muscle}`);

/** A muscle's Latin name ("gluteus medius"), the advanced picker's subtitle (v6 §D1). */
export const muscleLatin = (muscle: Muscle) => t(`muscleLatin.${muscle}`);

/** A muscle's anatomical name ("Mellersta sätesmuskeln"), the volume fold-out's (v6 §D1, R8-9). */
export const muscleAnatomy = (muscle: Muscle) => t(`muscleAnatomy.${muscle}`);

/** How much an exercise trains a muscle, in words: "Main muscle", "Helping muscle". */
export const muscleLevelLabel = (level: MuscleLevel) =>
  t(level === 1 ? "muscleLevel.main" : "muscleLevel.helping");
