// The built-in sports' own glyphs (v6 §D13), drawn like the equipment glyphs
// (equipment-shapes.ts): a 24 × 24 grid, round 1.8 strokes, no fills, simple
// enough to read at 22px. Your own sport shows the general sport glyph.
// Football, swimming, hiking, golf and yoga follow Tabler Icons, tennis
// Lucide Lab, alpine skiing Material Symbols and climbing Temaki (Tabler
// Icons: MIT, (c) 2020-2024 Paweł Kuna; Lucide Lab: ISC, (c) Lucide
// Contributors; Material Symbols: Apache 2.0, Google; Temaki: CC0).
import type { Shape } from "./equipment-shapes";

const dot = (cx: number, cy: number, r = 2): Shape => ({ cx, cy, r });

export const SPORT_ICONS = [
  "alpine-skiing",
  "cross-country-skiing",
  "football",
  "floorball",
  "padel",
  "tennis",
  "badminton",
  "swimming",
  "climbing",
  "hiking",
  "golf",
  "yoga",
] as const;
export type SportIconKind = (typeof SPORT_ICONS)[number];

export const SPORT_SHAPES: Record<SportIconKind, readonly Shape[]> = {
  // Skiing down the slope (after Material Symbols' downhill skiing): knees
  // softly bent, hips back and shoulders forward so the weight stays over
  // the feet, the arms reaching ahead.
  "alpine-skiing": [
    dot(16.3, 5.3, 1.5),
    "M12 19.5L13.5 15L10.5 11L14 7.5",
    "M14 7.5L18 10.5",
    "M3 17L20.5 21.8",
  ],
  // Striding along a track: the walking figure on a ski line.
  "cross-country-skiing": [
    dot(13, 4, 1.2),
    "M7.5 19L10 15.5",
    "M16 19L14 15.5L11 12.5L12 7.5",
    "M6.5 11.5L8.5 8.8L12 7.5L15 10.5L18 11.5",
    "M3 21H21",
  ],
  // A football: the pentagon in the middle and the seams out to its edge.
  football: [
    dot(12, 12, 9),
    "M12 7L16.8 10.5L15 16H9L7.2 10.5Z",
    "M12 7V3",
    "M15 16L17.5 19",
    "M16.8 10.5L20.5 9",
    "M9 16L6.5 19",
    "M7.2 10.5L3.5 9",
  ],
  // A floorball stick with its blade, and the ball.
  floorball: ["M19 3L11 18C10.5 19 11 20 12.5 20H17", dot(6, 18, 2)],
  // A padel racket: a solid round face with holes and a short handle.
  padel: [
    "M12 3C15.6 3 18 5.6 18 9C18 12.4 15.4 15 12 15C8.6 15 6 12.4 6 9C6 5.6 8.4 3 12 3Z",
    "M12 15V21",
    dot(10, 8, 0.3),
    dot(14, 8, 0.3),
    dot(12, 11.5, 0.3),
  ],
  // A tennis racket on the slant, the ball beside it.
  tennis: [
    "M10.7 4.7C13.7 1.7 18.1 1.1 20.5 3.5S22.3 10.3 19.3 13.3C17.8 14.8 16.3 15.6 15 15.8C12.9 16.3 10.9 15.9 9.5 14.5S7.7 11.1 8.2 9C8.6 7.5 9.4 6 10.7 4.7Z",
    "M9.5 14.5L3 21",
    dot(5, 7, 2),
  ],
  // A shuttlecock in flight, cork first: the rounded cork, the feather skirt
  // with its band and middle quill.
  badminton: [
    "M6.8 14L11.4 17.9L10.8 18.6A3 3 0 0 1 6.2 14.8Z",
    "M6.8 14L12.5 2.5C16.3 4.3 19.3 6.9 21.7 10.2L11.4 17.9",
    "M9.6 8.5L16.3 14.2",
    "M9.1 15.9L17.5 6",
  ],
  // A swimmer's head and arm over a wave.
  swimming: [
    dot(16, 9, 1.2),
    "M6 11L10 9L13.5 12L12 14",
    "M3 17C4.5 17 5 15.5 7 15.5S9.5 17 11 17S13.5 15.5 15 15.5S17.5 17 19 17S20.5 16.5 21 16.5",
  ],
  // Stepping up a wall (after Temaki's climbing): one hand high on it, a
  // foot up on a hold, the other arm and leg free.
  climbing: [
    "M20 2V22",
    dot(11.2, 6, 1.5),
    "M13 8.5L18.6 3.5",
    "M13 8.5L10.5 11L9 13.5",
    "M13 8.5L11.5 14",
    "M11.5 14L16 13L18.6 17",
    "M11.5 14L10.5 18L11.5 21.5",
  ],
  // A hiker with a pack and a walking stick.
  hiking: [
    dot(12, 4, 1.2),
    "M7 21L9 17",
    "M13 21V17L10 14L11 8L14 12L17 14",
    "M10 14L8.2 12.8C7.5 12.3 7.1 11.5 7.3 10.6L7.6 9.5C7.8 8.6 8.6 8 9.5 8H11",
    "M17 12V21",
  ],
  // The flag on the green.
  golf: [
    "M12 18V3L19 7L12 11",
    "M9 17.7C8.4 18 8 18.5 8 19C8 20.1 9.8 21 12 21S16 20.1 16 19C16 18.5 15.6 18 15 17.7",
  ],
  // A warrior pose: arms out, front knee bent.
  yoga: [
    dot(12, 4, 1.2),
    "M4 20H8L9.5 17",
    "M17 20L16 15H11L12 8",
    "M4 10L12 8L20 11",
  ],
};
