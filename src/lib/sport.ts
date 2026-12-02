// v6 §D13: a sport is an exercise in category "Sport", built in or your own,
// that logs one cardio set. Pure, so it is tested (tests/sport.test.ts).
import { catalogue } from "../data/catalogue";

/** The category a sport is stored with. */
export const SPORT_CATEGORY = "Sport";

/** Whether an exercise (a catalogue row or your own payload) is a sport. */
export const isSport = (entry: { category?: string | null }): boolean =>
  entry.category === SPORT_CATEGORY;

/** The standard sports' ids, in catalogue order. */
export const SPORT_IDS: readonly string[] = catalogue
  .filter(isSport)
  .map((e) => e.id);
