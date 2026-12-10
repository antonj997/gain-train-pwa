import {
  MAX_CARDIO_SETTINGS,
  type CustomExercise,
  type Library,
  type RecordDoc,
} from "./model";
import type { CardioFields } from "../lib/cardio";
import { customExercises } from "./selectors";

type Records = Record<string, RecordDoc>;
// Favouriting a built-in exercise saves a hidden custom exercise whose note marks it.
const FAVOURITE_PREFIX = "favourite:";
export const favouriteNote = (builtinId: string) =>
  FAVOURITE_PREFIX + builtinId;
const isFavouriteMarker = (exercise: CustomExercise) =>
  exercise.note.startsWith(FAVOURITE_PREFIX);

/** The hidden record marking a built-in exercise as a favourite, if any. */
export const favouriteMarker = (records: Records, builtinId: string) =>
  customExercises(records).find(
    (r) => r.payload.note === favouriteNote(builtinId),
  );

/** The save that stars or unstars an exercise. */
export type FavouriteChange = {
  id: string;
  payload: CustomExercise;
  deleted: boolean;
};

/**
 * Starring or unstarring: a custom exercise flips its own flag. A built-in
 * one keeps one marker record per exercise, with an id every device derives
 * the same way, and unstarring deletes it; starring again brings the same
 * record back instead of leaving a new tombstone each time.
 */
export function favouriteChange(
  records: Records,
  exercise: { id: string; name: string; category: string },
): FavouriteChange {
  const own = records[exercise.id];
  if (own?.kind === "exercise" && !own.deleted)
    return {
      id: exercise.id,
      payload: { ...own.payload, favourite: !own.payload.favourite },
      deleted: false,
    };
  const marker = favouriteMarker(records, exercise.id);
  return {
    // An older marker has a random id; delete that one.
    id: marker?.id ?? derivedUuid("favourite:" + exercise.id),
    payload: {
      name: exercise.name,
      category: exercise.category,
      note: favouriteNote(exercise.id),
      favourite: true,
    },
    deleted: !!marker,
  };
}

/** Exercises the user created, without favourite markers. */
export const ownExercises = (records: Records) =>
  customExercises(records)
    .filter((r) => !isFavouriteMarker(r.payload))
    .map((r) => ({ id: r.id, ...r.payload }));

/** Ids of favourite exercises: the user's own starred ones and marked built-ins. */
export function favouriteIds(records: Records) {
  const ids = new Set<string>();
  for (const { id, payload } of customExercises(records))
    if (isFavouriteMarker(payload))
      ids.add(payload.note.slice(FAVOURITE_PREFIX.length));
    else if (payload.favourite) ids.add(id);
  return ids;
}

/**
 * A version 4 UUID (needed by the server) built from a hash of `seed`, so every
 * device derives the same id for the same thing instead of making its own.
 */
export function derivedUuid(seed: string) {
  let h = [0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344];
  for (const ch of seed) {
    const c = ch.codePointAt(0)!;
    h = h.map((x, i) => Math.imul(x ^ (c + i), 0x9e3779b1) ^ (x >>> 15));
  }
  for (let round = 0; round < 4; round++)
    h = h.map((x, i) => Math.imul(x ^ h[(i + 1) % 4], 0x85ebca6b) ^ (x >>> 13));
  const hex = h.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "4" + hex.slice(13, 16),
    "89ab"[parseInt(hex[16], 16) % 4] + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join("-");
}

/** The id of an account's one `library` record. */
export const libraryRecordId = (account: string) =>
  derivedUuid("library:" + account);

const MAX_HIDDEN = 5000;
const MAX_GROUPS = 50;

/**
 * One library made from two: every hidden id of both, and `extra`'s groups
 * that `base` does not have by id. `base` wins for everything else.
 */
export function mergeLibraries(base: Library, extra: Library): Library {
  const groups = [...(base.groups ?? [])];
  for (const group of extra.groups ?? [])
    if (!groups.some((g) => g.id === group.id)) groups.push(group);
  const cardio = { ...extra.cardioFields, ...base.cardioFields };
  const units = { ...extra.weightUnits, ...base.weightUnits };
  const repHold = [
    ...new Set([...(base.repHold ?? []), ...(extra.repHold ?? [])]),
  ];
  // v6's per-exercise settings merge by exercise id, like the units.
  const perExercise = {} as Pick<
    Library,
    "exerciseNotes" | "weightSteps" | "restSeconds" | "askRir"
  >;
  for (const key of [
    "exerciseNotes",
    "weightSteps",
    "restSeconds",
    "askRir",
  ] as const) {
    const merged = { ...extra[key], ...base[key] };
    if (base[key] || Object.keys(merged).length)
      (perExercise as Record<string, unknown>)[key] = merged;
  }
  return {
    ...extra,
    ...base,
    ...perExercise,
    ...(Object.keys(cardio).length ? { cardioFields: cardio } : {}),
    ...(base.weightUnits || Object.keys(units).length
      ? { weightUnits: units }
      : {}),
    ...(base.repHold || repHold.length
      ? { repHold: repHold.slice(0, MAX_CARDIO_SETTINGS) }
      : {}),
    hiddenExerciseIds: [
      ...new Set([...base.hiddenExerciseIds, ...extra.hiddenExerciseIds]),
    ].slice(0, MAX_HIDDEN),
    ...(groups.length || base.groups
      ? { groups: groups.slice(0, MAX_GROUPS) }
      : {}),
  };
}

/**
 * The account's library settings as saved, or empty ones. Save changes on top
 * of this so one setting (hidden exercises, groups) never drops the other.
 * Library records other than the account's own (an earlier phone-log copy
 * brought one) are merged in; `saveLibrary` folds them into the account's.
 */
export function libraryOf(records: Records, account: string): Library {
  const own = libraryRecordId(account);
  const record = records[own];
  let library: Library =
    record?.kind === "library" && !record.deleted
      ? record.payload
      : { hiddenExerciseIds: [] };
  for (const r of Object.values(records))
    if (r.kind === "library" && !r.deleted && r.id !== own)
      library = mergeLibraries(library, r.payload);
  return library;
}

/**
 * The cardio fields the user chose, by exercise id. The account's library
 * wins over any other library record (see libraryOf).
 */
export const savedCardioFields = (records: Records, account: string) =>
  libraryOf(records, account).cardioFields ?? {};

/** The library with one exercise's cardio fields saved. */
export function withCardioFields(
  library: Library,
  exerciseId: string,
  fields: CardioFields,
): Library {
  return {
    ...library,
    cardioFields: {
      ...library.cardioFields,
      [exerciseId]: {
        fields: [...fields.fields],
        distanceUnit: fields.distanceUnit,
      },
    },
  };
}

/** Ids of exercises the user hid from their catalogue, built-in or their own. */
export function hiddenIds(records: Records) {
  const ids = new Set<string>();
  for (const r of Object.values(records))
    if (r.kind === "library" && !r.deleted)
      for (const id of r.payload.hiddenExerciseIds) ids.add(id);
  return ids;
}

/** The hidden list after hiding or unhiding one exercise. */
export function withHidden(
  hidden: ReadonlySet<string>,
  id: string,
  hide: boolean,
) {
  const next = new Set(hidden);
  if (hide) next.add(id);
  else next.delete(id);
  return [...next];
}

/** The items the user has not hidden. */
export const visibleExercises = <T extends { id: string }>(
  items: readonly T[],
  hidden: ReadonlySet<string>,
) => items.filter((item) => !hidden.has(item.id));
