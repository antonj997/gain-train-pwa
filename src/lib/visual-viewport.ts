/** What window.visualViewport reports, or null where there is none. */
export type VisualViewportReading = {
  height: number;
  offsetTop: number;
  scale: number;
} | null;

export type ViewportMetrics = {
  /** The visible height (--viewport-height). */
  height: number;
  /** How far the visible area is scrolled down the layout viewport (--viewport-top). */
  top: number;
  /**
   * How far the visible area's bottom edge sits above the layout viewport's
   * (--viewport-bottom): what `bottom` a fixed bar needs to rest on the screen's
   * bottom edge. Negative when the visible area has slid below the layout
   * viewport, as iPhone does while a page scrolls with a field focused;
   * positive above an on-screen keyboard. 0 while no such field is focused.
   */
  bottom: number;
  /** An on-screen keyboard covers the lower part of the screen. */
  keyboardOpen: boolean;
};

/** A keyboard is at least this tall; a smaller gap is a bar or rounding. */
const KEYBOARD_MIN = 140;

/**
 * The visible area against the layout viewport that `position: fixed` uses.
 * While the page is pinch-zoomed nothing follows the visible area, so the
 * browser's own panning shows the bars where they are.
 */
export function viewportMetrics(
  innerHeight: number,
  viewport: VisualViewportReading,
  editing: boolean,
): ViewportMetrics {
  const unzoomed = !viewport || Math.abs(viewport.scale - 1) < 0.05;
  // With no field that brings up the phone's keyboard, nothing covers the
  // screen: the layout viewport is what shows. iPhone (iOS 26, WebKit bug
  // 297779) can keep a stale offsetTop and a short height after its keyboard
  // closes, until the app is restarted; read as they are, they pushed the
  // workout's dock and number pad off the screen, and every tap on a set
  // field scrolled the page to its foot.
  if (!viewport || !unzoomed || !editing)
    return { height: innerHeight, top: 0, bottom: 0, keyboardOpen: false };
  const { height, offsetTop: top } = viewport;
  // Whole pixels: subpixel noise would restyle the page on every scroll.
  const bottom = Math.round(innerHeight - top - height);
  return {
    height,
    top,
    bottom: Object.is(bottom, -0) ? 0 : bottom,
    keyboardOpen: editing && innerHeight - height > KEYBOARD_MIN,
  };
}

/** The parts of a focused element opensKeyboard reads. */
type FocusedElement = Pick<
  Element,
  "matches" | "getAttribute" | "hasAttribute"
>;

/**
 * Whether the focused element brings up the phone's own keyboard: a text
 * field, unless it is read-only or types on the app's number pad
 * (inputmode="none", the workout's kg and reps fields). Only then can a short
 * visible area be a keyboard, so a stale reading after a keyboard closes never
 * hides the dock that holds the pad.
 */
export function opensKeyboard(el: FocusedElement | null | undefined) {
  if (!el?.matches("input, textarea, select")) return false;
  if (el.hasAttribute("readonly")) return false;
  return el.getAttribute("inputmode") !== "none";
}
