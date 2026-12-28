/**
 * The bar and the plates at hand on this device (gt-bar-kg, gt-plates), and
 * what to load for a weight. The warm-up sheet, the number pad and the focus
 * view share them. The arithmetic is pure and tested (tests/barbell.test.ts).
 */
import { local, storageKeys, writeStored } from "./storage";
import { BARS, DEFAULT_BAR, PLATES, platesPerSide } from "./warmup";

export const BARBELL_EVENT = "gain-barbell-change";

export type Barbell = {
  /** The bar in kg: 20, 15 or 10. */
  bar: number;
  /** The plates at hand in kg, heaviest first. */
  plates: number[];
  /** Draw the loaded bar on the pad and in the focus view (on by default). */
  show: boolean;
};

export function readBarbell(): Barbell {
  const bar = Number(local.getItem(storageKeys.barKg));
  const chosen = (local.getItem(storageKeys.plates) ?? "")
    .split(",")
    .map(Number)
    .filter((p) => (PLATES as readonly number[]).includes(p));
  return {
    bar: (BARS as readonly number[]).includes(bar) ? bar : DEFAULT_BAR,
    plates: chosen.length ? chosen : [...PLATES],
    show: local.getItem(storageKeys.showPlates) !== "false",
  };
}

export function saveBarbell(change: Partial<Barbell>) {
  const next = { ...readBarbell(), ...change };
  writeStored(
    storageKeys.barKg,
    next.bar === DEFAULT_BAR ? null : String(next.bar),
  );
  writeStored(
    storageKeys.plates,
    next.plates.length === PLATES.length ? null : next.plates.join(","),
  );
  writeStored(storageKeys.showPlates, next.show ? null : "false");
  window.dispatchEvent(new Event(BARBELL_EVENT));
}

/** The plates with `plate` added or taken away, heaviest first; one always stays. */
export function togglePlate(
  plates: readonly number[],
  plate: number,
): number[] {
  if (!plates.includes(plate)) return [...plates, plate].sort((a, b) => b - a);
  return plates.length > 1 ? plates.filter((p) => p !== plate) : [...plates];
}

export type BarLoad =
  /** The plates per side, heaviest first; none is the empty bar. */
  | { kind: "plates"; plates: number[] }
  /** Lighter than the bar. */
  | { kind: "light" }
  /** The plates cannot make it; the closest weight they can make, if any. */
  | { kind: "uneven"; nearest: number; plates: number[] };

/** How far from the weight a loadable one is looked for (kg). */
const REACH = 25;

/** What to load on a `bar` kg bar for `kg`, or null without a weight. */
export function barLoad(
  kg: number | null,
  { bar, plates }: Pick<Barbell, "bar" | "plates">,
): BarLoad | null {
  if (kg === null || !(kg > 0)) return null;
  if (kg < bar - 1e-9) return { kind: "light" };
  const exact = platesPerSide(kg, bar, plates);
  if (exact) return { kind: "plates", plates: exact };
  // Every loadable weight is the bar plus an even number of plates, all of
  // them multiples of 1.25: walk those outwards, the lighter one first.
  const base = Math.floor((kg - bar) / 2.5);
  for (let i = 0; i * 2.5 <= REACH; i++) {
    const near = [base - i, base + 1 + i]
      .filter((n) => n >= 0)
      .map((n) => bar + n * 2.5)
      .sort((a, b) => Math.abs(a - kg) - Math.abs(b - kg) || a - b);
    for (const weight of near) {
      const made = platesPerSide(weight, bar, plates);
      if (made) return { kind: "uneven", nearest: weight, plates: made };
    }
  }
  return { kind: "uneven", nearest: bar, plates: [] };
}
