// The muscles the muscle map draws, and how much an exercise trains each.
// The detailed map (exercise page, plan status) shows every muscle; the small
// exercise icon groups them into zones. Ids are stored in custom exercises, so
// they never change.
import type { MuscleGroup } from "./muscle-sets";

export const MUSCLES = [
  "chest",
  "upperChest",
  "frontDelts",
  "sideDelts",
  "rearDelts",
  "biceps",
  "brachialis",
  "triceps",
  "forearms",
  "abs",
  "obliques",
  "traps",
  "upperBack",
  "lats",
  "lowerBack",
  "glutes",
  "abductors",
  "quads",
  "hamstrings",
  "adductors",
  "calves",
  "soleus",
  "tibialis",
  // v6 §D1: iliopsoas. Appended last, since ids are stored and never reordered.
  "hipFlexors",
] as const;
export type Muscle = (typeof MUSCLES)[number];

/** The muscle group (the app's categories) each muscle belongs to. */
export const MUSCLE_GROUP: Record<Muscle, MuscleGroup> = {
  chest: "Chest",
  upperChest: "Chest",
  frontDelts: "Shoulders",
  sideDelts: "Shoulders",
  rearDelts: "Shoulders",
  biceps: "Arms",
  brachialis: "Arms",
  triceps: "Arms",
  forearms: "Arms",
  abs: "Core",
  obliques: "Core",
  traps: "Back",
  upperBack: "Back",
  lats: "Back",
  lowerBack: "Back",
  glutes: "Glutes",
  abductors: "Glutes",
  quads: "Legs",
  hamstrings: "Legs",
  adductors: "Legs",
  calves: "Legs",
  soleus: "Legs",
  tibialis: "Legs",
  hipFlexors: "Legs",
};

/**
 * The volume card's groups (v6 §D1, §D11): the main muscles, judged against
 * 10–20 hard sets a week, and the minor ones, drawn on the map but never
 * judged. Every muscle sits in exactly one group, its own MUSCLE_GROUP.
 */
export const VOLUME_GROUPS: readonly {
  group: MuscleGroup;
  main: readonly Muscle[];
  minor: readonly Muscle[];
}[] = [
  { group: "Chest", main: ["chest"], minor: ["upperChest"] },
  { group: "Back", main: ["lats", "upperBack"], minor: ["traps", "lowerBack"] },
  {
    group: "Shoulders",
    main: ["frontDelts", "sideDelts", "rearDelts"],
    minor: [],
  },
  {
    group: "Arms",
    main: ["biceps", "triceps"],
    minor: ["brachialis", "forearms"],
  },
  {
    group: "Legs",
    main: ["quads", "hamstrings", "calves"],
    minor: ["adductors", "soleus", "tibialis", "hipFlexors"],
  },
  { group: "Glutes", main: ["glutes"], minor: ["abductors"] },
  { group: "Core", main: [], minor: ["abs", "obliques"] },
];

/** The twelve main muscles judged against 10–20 hard sets a week, in VOLUME_GROUPS order. */
export const JUDGED_MUSCLES: readonly Muscle[] = VOLUME_GROUPS.flatMap(
  (g) => g.main,
);

/** Whether a muscle is judged against 10–20 (a main muscle of its group). */
export const isJudged = (muscle: Muscle) => JUDGED_MUSCLES.includes(muscle);

/**
 * How much an exercise trains a muscle: 1 for a main muscle (a set counts as
 * one set for it), 0.5 for a helping muscle (half a set). Muscles it does not
 * train are left out.
 */
export const MUSCLE_LEVELS = [1, 0.5] as const;
export type MuscleLevel = (typeof MUSCLE_LEVELS)[number];
export type ExerciseMuscles = Partial<Record<Muscle, MuscleLevel>>;

export const isMuscle = (value: string): value is Muscle =>
  (MUSCLES as readonly string[]).includes(value);

export const isMuscleLevel = (value: unknown): value is MuscleLevel =>
  (MUSCLE_LEVELS as readonly unknown[]).includes(value);

/**
 * The entries of a stored `muscles` value this version knows, in MUSCLES
 * order. A newer app may add muscles or levels: they are dropped here rather
 * than failing the record, and a save keeps them (keepUnknownFields), so
 * whatever reads a custom exercise's muscles goes through this.
 */
export function knownMuscles(value: unknown): ExerciseMuscles {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const stored = value as Record<string, unknown>;
  const muscles: ExerciseMuscles = {};
  for (const muscle of MUSCLES)
    if (Object.hasOwn(stored, muscle) && isMuscleLevel(stored[muscle]))
      muscles[muscle] = stored[muscle];
  return muscles;
}
