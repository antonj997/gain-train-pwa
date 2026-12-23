// Library's parts (v6 §E1): three tabs chosen with `?tab=` (Rutiner,
// Övningar, Scheman), and Upptäck, a page of its own behind Rutiner chosen
// with `?view=`. Pure, so it is tested
// (tests/today-and-redirects.test.ts).
import type { MessageKey } from "../i18n";

export type LibraryTab = "routines" | "exercises" | "plans";
export type RoutinesView = "mine" | "discover";

export const LIBRARY_TABS = [
  { value: "routines", label: "library.routines" },
  { value: "exercises", label: "library.exercises" },
  { value: "plans", label: "library.plans" },
] as const satisfies readonly { value: LibraryTab; label: MessageKey }[];

/** The ready programmes under your routines; + scrolls to them. */
export const PROGRAMS_ID = "ready-programs";

/** The tab `?tab=` names; Rutiner for anything else. */
export const libraryTabOf = (value: string | null): LibraryTab =>
  value === "exercises" || value === "plans" ? value : "routines";

/** What `?view=` names: Upptäck, or your own routines for anything else. */
export const routinesViewOf = (value: string | null): RoutinesView =>
  value === "discover" ? "discover" : "mine";
