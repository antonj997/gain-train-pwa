// The built-in sports' own glyphs (v6 §D13), drawn like the equipment glyphs
// (equipment-shapes.ts): a 24 × 24 grid, round 1.8 strokes, no fills, simple
// enough to read at 22px. Your own sport shows the general sport glyph.
import type { Shape } from "./equipment-shapes";

const dot = (cx: number, cy: number, r = 2): Shape => ({ cx, cy, r });

export const SPORT_ICONS = [
  "alpine-skiing",
  "cross-country-skiing",
  "football",
  "floorball",
  "padel",
  "tennis",
  "swimming",
  "climbing",
  "hiking",
  "golf",
  "yoga",
] as const;
export type SportIconKind = (typeof SPORT_ICONS)[number];

export const SPORT_SHAPES: Record<SportIconKind, readonly Shape[]> = {
  // A skier crouched down a slope, a pole behind.
  "alpine-skiing": [
    dot(17, 3.5),
    "M15 6.5L9.5 10.5L14.5 13.5L12.5 18.5",
    "M13.5 8L18 10.5L19.5 15",
    "M3 15.5L21 21",
  ],
  // A skier striding on flat ground, a pole in each hand.
  "cross-country-skiing": [
    dot(12.5, 3.5),
    "M12 6.5L11 13",
    "M11.8 8.5L16 12L18 20",
    "M11.8 8.5L8 11L4.5 18.5",
    "M11 13L14.5 16.5L15 20.5",
    "M11 13L8.5 20.5",
    "M3 20.5H21",
  ],
  // A football: the pentagon in the middle and the seams out to its edge.
  football: [
    dot(12, 12, 9),
    "M12 8.6L15.2 11L14 14.7H10L8.8 11Z",
    "M12 8.6V3",
    "M15.2 11L20.6 9.4",
    "M14 14.7L17.3 19.3",
    "M10 14.7L6.7 19.3",
    "M8.8 11L3.4 9.4",
  ],
  // A floorball stick with its blade, and the ball.
  floorball: [
    "M18 3L11.5 16.5C11 17.6 11.5 19 13 19H17.5",
    dot(6, 17.5, 2.5),
  ],
  // A padel racket: a solid round face with holes, a short handle.
  padel: [
    "M12 2.5C16 2.5 18.5 5.3 18.5 9C18.5 12.6 15.8 15.5 12 15.5C8.2 15.5 5.5 12.6 5.5 9C5.5 5.3 8 2.5 12 2.5Z",
    "M12 15.5V21.5",
    dot(9.5, 7.5, 0.4),
    dot(14.5, 7.5, 0.4),
    dot(12, 11, 0.4),
  ],
  // A tennis racket: an oval strung head on a long handle.
  tennis: [
    "M6.5 8.5A5.5 6.5 0 1 0 17.5 8.5A5.5 6.5 0 1 0 6.5 8.5Z",
    "M9.8 2.5V14.5",
    "M14.2 2.5V14.5",
    "M6.7 6.3H17.3",
    "M6.7 10.7H17.3",
    "M12 15V21.5",
  ],
  // A swimmer's head and arm over two waves.
  swimming: [
    dot(17, 7),
    "M4 12L9 8.5L13.5 11",
    "M2 15.5C4 14 6 14 8 15.5S12 17 14 15.5S18 14 20 15.5L22 15.5",
    "M2 19.5C4 18 6 18 8 19.5S12 21 14 19.5S18 18 20 19.5L22 19.5",
  ],
  // A climber reaching up a wall.
  climbing: [
    "M21 2V22",
    dot(13, 6),
    "M12.5 9L11.5 14",
    "M12.5 9.5L17 5",
    "M12.2 11L17 12.5",
    "M11.5 14L16.5 17",
    "M11.5 14L9 19.5L12 21",
  ],
  // Two peaks, a flag on the higher one.
  hiking: [
    "M2 21L9.5 9L13.5 15L16.5 11L22 21Z",
    "M9.5 9V3L13.5 4.5L9.5 6",
  ],
  // The flag on the green, the ball by it.
  golf: [
    "M9 20V3L17.5 6.5L9 10",
    "M3 20.5C6 19 14 19 21 20.5",
    dot(16, 16, 1.6),
  ],
  // Sitting cross-legged, hands on the knees.
  yoga: [
    dot(12, 4.5),
    "M12 7.5V14",
    "M12 9.5L8 13.5H5",
    "M12 9.5L16 13.5H19",
    "M4 19C8 15.5 16 15.5 20 19",
    "M7.5 19H16.5",
  ],
};
