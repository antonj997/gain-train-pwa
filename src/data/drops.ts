// A drop (`drop: true`) continues the set above it at a lower weight. These
// rules keep drops attached to a working set. Type-only imports from ./model:
// model.ts imports normalizeDrops from here, and a runtime import would be a cycle.
import type { WorkoutSet } from "./model";
import { hasExtraWeight } from "../lib/set-load";
import { t } from "../i18n";

export type SetTone = "working" | "warmup" | "winddown" | "drop";
export type SetBadgeInfo = {
  text: string;
  tone: SetTone;
  /** The badge button's accessible name; it differs for every row of an exercise. */
  label: string;
  title: string;
  /**
   * Names the set to assistive technology, unique within an exercise: "set 2",
   * "warm-up set 1", "cool-down set 1" or "drop 1 after set 2".
   */
  name: string;
  /** A short visible name for tight headings: "Set 2", "Warm-up 1", "Drop 1". */
  short: string;
};

export const isDrop = (set: WorkoutSet) => set.drop === true;

/**
 * A set and its drops. `start` is the set's index, found by walking back over
 * drops from `index`; `end` is exclusive, just after its last drop.
 */
export function dropGroup(sets: WorkoutSet[], index: number) {
  let start = index;
  while (start > 0 && isDrop(sets[start])) start--;
  let end = start + 1;
  while (end < sets.length && isDrop(sets[end])) end++;
  return { start, end };
}

/**
 * Older app versions show drops as ordinary sets, so they can leave a drop
 * first, after a warm-up or cool-down, or checked on its own. Such a drop
 * becomes an ordinary set instead of making the record invalid.
 */
export function normalizeDrops(sets: WorkoutSet[]): WorkoutSet[] {
  let parent: WorkoutSet | undefined;
  let changed = false;
  const result: WorkoutSet[] = [];
  for (const set of sets) {
    let next = set;
    if (isDrop(set)) {
      const placed =
        parent?.section === "working" &&
        set.section === "working" &&
        set.done === parent.done;
      if (!placed) {
        next = { ...set };
        delete next.drop;
        changed = true;
      }
    }
    if (!isDrop(next)) parent = next;
    result.push(next);
  }
  return changed ? result : sets;
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;

/**
 * A drop's weight (v6 B5): 20 % under `kg`, rounded to the exercise's step
 * (60 → 50 on a 5 kg step, 52.5 → 42.5 on 2.5), never under 0. With `from`,
 * the last drop's weight ("+ Drop"), a value that rounds back to it goes one
 * step lower (10 → 5 on a 5 kg step).
 */
export function dropMinus20(kg: number, step: number, from?: number): number {
  const size = step > 0 ? step : 2.5;
  let next = round3(Math.round((kg * 0.8) / size) * size);
  if (from !== undefined && next >= from) next = round3(from - size);
  return Math.max(0, next);
}

/**
 * Adds a blank drop after the set's existing drops. It continues the last row
 * of the group: same load, and 20 % under that row's weight, rounded to the
 * exercise's step (2.5 kg when not given). `next` ("+ Drop") steps one lower
 * when that rounds back to the row it follows.
 */
export function addDrop(
  sets: WorkoutSet[],
  setId: string,
  step = 2.5,
  next = false,
): WorkoutSet[] {
  const index = sets.findIndex((set) => set.id === setId);
  const target = sets[index];
  if (!target || target.done || target.section !== "working") return sets;
  const { end } = dropGroup(sets, index);
  const above = sets[end - 1];
  const extra = hasExtraWeight(above);
  const weight =
    (above.load === "weight" || extra) && above.weight !== null
      ? dropMinus20(above.weight, step, next ? above.weight : undefined)
      : null;
  // Added weight that rounds down to 0 kg is plain bodyweight.
  const plain = extra && weight === 0;
  const added: WorkoutSet = {
    id: crypto.randomUUID(),
    reps: null,
    weight: plain ? null : weight,
    load: above.load,
    ...(above.measure ? { measure: above.measure } : {}),
    ...(above.extraWeight !== undefined && !plain
      ? { extraWeight: above.extraWeight }
      : {}),
    section: "working",
    done: false,
    drop: true,
  };
  return [...sets.slice(0, end), added, ...sets.slice(end)];
}

/**
 * "+ Drop" (v6 B5): the next drop after the last drop of the last set that
 * has one, 20 % under it to the step. The sets come back unchanged, with no
 * id, when the exercise has no drop (or that set is checked).
 */
export function addNextDrop(
  sets: WorkoutSet[],
  step = 2.5,
): { sets: WorkoutSet[]; id: string | null } {
  let last = sets.length - 1;
  while (last >= 0 && !isDrop(sets[last])) last--;
  if (last < 0) return { sets, id: null };
  const { start, end } = dropGroup(sets, last);
  if (isDrop(sets[start])) return { sets, id: null };
  const next = addDrop(sets, sets[start].id, step, true);
  return next === sets ? { sets, id: null } : { sets: next, id: next[end].id };
}

/** A set goes with its drops; a drop goes alone. */
export function removeSetOrDrop(sets: WorkoutSet[], setId: string) {
  const index = sets.findIndex((set) => set.id === setId);
  if (index < 0) return sets;
  const end = isDrop(sets[index]) ? index + 1 : dropGroup(sets, index).end;
  return [...sets.slice(0, index), ...sets.slice(end)];
}

/**
 * Moves a set, and the drops after it, to another section. A section other
 * than working has no drops, so they become ordinary sets of that section.
 */
export function changeSection(
  sets: WorkoutSet[],
  setId: string,
  section: WorkoutSet["section"],
  /** The hold on a set's badge changes a checked set's type too. */
  { allowDone = false }: { allowDone?: boolean } = {},
) {
  const index = sets.findIndex((set) => set.id === setId);
  const target = sets[index];
  if (!target || (target.done && !allowDone) || target.section === section)
    return sets;
  const { end } = dropGroup(sets, index);
  return sets.map((set, i) => {
    if (i < index || i >= end) return set;
    const result = { ...set, section };
    if (section !== "working") delete result.drop;
    return result;
  });
}

/** Sets of a section are numbered among those that are not drops. */
export function setBadge(sets: WorkoutSet[], index: number): SetBadgeInfo {
  const set = sets[index];
  const ordinal = (section: WorkoutSet["section"], through: number) =>
    sets
      .slice(0, through + 1)
      .filter((s) => s.section === section && !isDrop(s)).length;
  if (isDrop(set)) {
    const { start } = dropGroup(sets, index);
    // Position within the group; a drop with no set above it still counts from 1.
    const position = index - start + (isDrop(sets[start]) ? 1 : 0);
    const parent = ordinal("working", start);
    return {
      text: "↓",
      tone: "drop",
      label: t("badge.dropLabel", { position, parent }),
      title: t("badge.dropTitle"),
      name: t("badge.dropName", { position, parent }),
      short: t("badge.dropShort", { position }),
    };
  }
  if (set.section === "warmup") {
    const n = ordinal("warmup", index);
    return {
      text: t("badge.warmupText"),
      tone: "warmup",
      label: t("badge.warmupLabel", { n }),
      title: t("badge.warmupTitle"),
      name: t("badge.warmupName", { n }),
      short: t("badge.warmupShort", { n }),
    };
  }
  if (set.section === "winddown") {
    const n = ordinal("winddown", index);
    return {
      text: t("badge.cooldownText"),
      tone: "winddown",
      label: t("badge.cooldownLabel", { n }),
      title: t("badge.cooldownTitle"),
      name: t("badge.cooldownName", { n }),
      short: t("badge.cooldownShort", { n }),
    };
  }
  const n = ordinal("working", index);
  return {
    text: String(n),
    tone: "working",
    label: t("badge.setLabel", { n }),
    title: t("badge.setTitle", { n }),
    name: t("badge.setName", { n }),
    short: t("badge.setTitle", { n }),
  };
}

const SECTIONS: readonly WorkoutSet["section"][] = [
  "warmup",
  "working",
  "winddown",
];

/**
 * The two other types a set can take, each with the badge the set would
 * have as that type ("U", "3", "N"): the choices the hold on a badge offers.
 * None for a drop.
 */
export function otherSectionBadges(
  sets: WorkoutSet[],
  index: number,
): { section: WorkoutSet["section"]; badge: SetBadgeInfo }[] {
  const set = sets[index];
  if (!set || isDrop(set)) return [];
  return SECTIONS.filter((section) => section !== set.section).map(
    (section) => ({
      section,
      badge: setBadge(
        changeSection(sets, set.id, section, { allowDone: true }),
        index,
      ),
    }),
  );
}
