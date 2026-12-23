import type { NavDirection } from "@/lib/page-transition";
import { motionMs } from "@/lib/slow-motion";
import { sweepSlowMotion } from "@/lib/slow-motion-player";
import { MOTION } from "@/lib/motion";

/**
 * Page slides. A navigation from a tab, the Settings gear or a Back button runs
 * inside `document.startViewTransition` where the browser has it (Safari 18,
 * Chrome): <html data-nav-dir> picks the ::view-transition keyframes in
 * styles/pages.css, and the bottom bar has its own view-transition-name so it
 * stays still. Anything else (no API, back/forward, a navigation from code)
 * gets the fallback: the new page's <main> slides in with the Web Animations
 * API. Both read the motion tokens, so reduced motion becomes a short fade.
 */

type Pending = { done: () => void };
type Transition = ReturnType<Document["startViewTransition"]>;

/** The navigation a running view transition is waiting for. */
let pending: Pending | null = null;
let current: Transition | null = null;

/** Never keep the old page frozen on screen for longer than this. */
const MAX_WAIT_MS = 800;

export function canViewTransition() {
  return (
    typeof document !== "undefined" &&
    typeof document.startViewTransition === "function"
  );
}

const quiet = (promise: Promise<unknown> | undefined) => {
  promise?.catch(() => {});
};

/**
 * Runs `navigate` inside a view transition that slides the page in
 * `direction`. Without the API, or if the browser refuses, it navigates at
 * once (and the location change then runs the fallback).
 */
export function navigateWithTransition(
  direction: NavDirection | "morph" | "expand" | "shrink",
  navigate: () => void,
) {
  if (!canViewTransition()) {
    navigate();
    return;
  }
  // A tap during a running slide: let the waiting one capture what is there.
  pending?.done();
  const root = document.documentElement;
  root.dataset.navDir = direction;
  let navigated = false;
  let transition: Transition;
  try {
    transition = document.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          let settled = false;
          const self: Pending = {
            done: () => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              if (pending === self) pending = null;
              resolve();
            },
          };
          const timer = setTimeout(self.done, MAX_WAIT_MS);
          pending = self;
          navigated = true;
          try {
            navigate();
          } catch (error) {
            self.done();
            throw error;
          }
        }),
    );
  } catch {
    // Some WebKit builds throw on a transition they cannot run.
    if (root.dataset.navDir === direction) delete root.dataset.navDir;
    if (!navigated) navigate();
    return;
  }
  current = transition;
  const clear = () => {
    if (current !== transition) return;
    current = null;
    delete root.dataset.navDir;
  };
  transition.finished.then(clear, clear);
  // Slow motion catches the pseudo-elements' animations on their first frame.
  quiet(transition.ready.then(sweepSlowMotion));
  quiet(transition.updateCallbackDone);
}

/**
 * Called when a new route has rendered. If a view transition is waiting for
 * it, lets it capture the new page once the page has loaded (not its
 * "Opening…" placeholder) and returns true. Returns false when no transition
 * was waiting, so the caller plays the fallback instead.
 */
export function settlePageTransition(main: HTMLElement | null) {
  const waiting = pending;
  if (!waiting) return false;
  const loading = () => main?.querySelector("[data-page-loading]");
  if (!main || !loading() || typeof MutationObserver === "undefined") {
    waiting.done();
    return true;
  }
  const observer = new MutationObserver(() => {
    if (loading()) return;
    observer.disconnect();
    waiting.done();
  });
  observer.observe(main, { childList: true, subtree: true });
  // The waiting transition's own timer ends it at the latest.
  setTimeout(() => observer.disconnect(), MAX_WAIT_MS);
  return true;
}

const ms = (value: string, fallback: number) => {
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return fallback;
  return /ms\s*$/.test(value) ? n : /s\s*$/.test(value) ? n * 1000 : n;
};
const px = (value: string, fallback: number) => {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
};

/** Where the fallback's new page starts, as a sign: + from the right, − from the left. */
const ENTRY_SIDE: Record<NavDirection, 1 | -1> = {
  right: 1,
  push: 1,
  left: -1,
  pop: -1,
};

/** The fallback: slides the freshly rendered page in, on transform and opacity only. */
export function animatePageEntry(main: HTMLElement, direction: NavDirection) {
  if (typeof main.animate !== "function") return;
  try {
    const css = getComputedStyle(document.documentElement);
    const duration = ms(
      css.getPropertyValue("--gt-page-duration"),
      MOTION.page,
    );
    const easing = css.getPropertyValue("--gt-ease-out").trim() || "ease-out";
    // A pop has no old page left to slide away, so the page under it drifts in.
    const shift =
      direction === "pop"
        ? px(css.getPropertyValue("--gt-page-exit-shift"), 12)
        : px(css.getPropertyValue("--gt-page-shift"), 32);
    if (duration <= 0) return;
    main.animate(
      [
        {
          opacity: 0,
          transform: `translate3d(${ENTRY_SIDE[direction] * shift}px, 0, 0)`,
        },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      { duration, easing },
    );
    sweepSlowMotion();
  } catch {
    // An animation is never worth an error.
  }
}

let enteringTimer: ReturnType<typeof setTimeout> | undefined;

/** Marks <main> for the cards' short stagger (styles/pages.css) while a page arrives. */
export function markPageEntering(main: HTMLElement) {
  // The page remounts on every route, so its cards start the stagger afresh.
  clearTimeout(enteringTimer);
  main.setAttribute("data-entering", "");
  enteringTimer = setTimeout(
    () => main.removeAttribute("data-entering"),
    motionMs(MAX_WAIT_MS + 400),
  );
}

/**
 * Train's "Workout in progress" card becomes the workout's top bar. With view
 * transitions the tapped card and the workout's bar share the
 * `workout-head` view-transition-name (and the name `workout-title`) while
 * <html data-nav-dir="morph">, so the browser grows one into the other; see
 * styles/pages.css. Without the API the workout page rises into place
 * instead (`playMorphFallback`, called by the page transitions on arrival).
 */
let morphFallback = false;
export function morphToWorkout(card: HTMLElement, navigate: () => void) {
  if (!canViewTransition()) {
    morphFallback = true;
    navigate();
    return;
  }
  card.classList.add("is-morph-source");
  const clear = () => card.classList.remove("is-morph-source");
  navigateWithTransition("morph", navigate);
  // The old page was captured with the name; the card leaves with the page.
  if (current) current.finished.then(clear, clear);
  else clear();
}

/** The fallback: the workout page fades in, rising 12px. True when it ran. */
export function playMorphFallback(main: HTMLElement) {
  if (!morphFallback) return false;
  morphFallback = false;
  if (typeof main.animate !== "function") return true;
  try {
    const css = getComputedStyle(document.documentElement);
    const duration = ms(
      css.getPropertyValue("--gt-page-duration"),
      MOTION.page,
    );
    const easing = css.getPropertyValue("--gt-ease-out").trim() || "ease-out";
    const reduced = duration < 200;
    main.animate(
      reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: "translate3d(0, 12px, 0)" },
            { opacity: 1, transform: "translate3d(0, 0, 0)" },
          ],
      { duration, easing },
    );
    sweepSlowMotion();
  } catch {
    // An animation is never worth an error.
  }
  return true;
}

/**
 * The route the page transitions last settled on. Read while a new route
 * renders, it is still the route being left, so Train can tell it is coming
 * back from a workout and shrink the card back from the top bar.
 */
let shownPath = "";
export const settledPath = () => shownPath;
export function noteSettledPath(pathname: string) {
  shownPath = pathname;
}

/**
 * An exercise's row grows into its page and the page shrinks back into the
 * row. The row last opened is remembered with where its list was scrolled, so
 * Back finds both; the names the browser morphs by are in styles/pages.css.
 */
let opened: {
  /** The list's route and the exercise's. */
  from: string;
  to: string;
  scrollY: number;
} | null = null;

const EXPANDING = "is-expand-source";

function growing(row: HTMLElement, direction: "expand" | "shrink") {
  row.classList.add(EXPANDING);
  const clear = () => row.classList.remove(EXPANDING);
  // Without a transition of ours nothing reads the class.
  if (current && document.documentElement.dataset.navDir === direction)
    current.finished.then(clear, clear);
  else clear();
}

/** Remembers the list a row on it is opened from. */
export function rememberRow(from: string, to: string) {
  opened = { from, to, scrollY: window.scrollY };
}

/** Opens a page from its row: the row grows into it. */
export function expandFromRow(row: HTMLElement, navigate: () => void) {
  row.classList.add(EXPANDING);
  navigateWithTransition("expand", navigate);
  growing(row, "expand");
}

/** How Back leaves a page: into the row it grew from, or as a slide. */
export const backDirection = (pathname: string): "shrink" | "pop" =>
  opened?.to === pathname && window.history.state?.idx > 0 ? "shrink" : "pop";

/**
 * Back on the list a row was opened from: scrolls to where it was and gives
 * the row its part in the shrink. False when this is not that way back. The
 * list may have changed meanwhile: a row out of view is brought into it, and
 * with no row the page slides away as usual.
 */
export function returnToRow(from: string, to: string, main: HTMLElement) {
  if (!opened || opened.to !== from || opened.from !== to) return false;
  const { scrollY } = opened;
  opened = null;
  window.scrollTo(0, scrollY);
  const row = [...main.querySelectorAll<HTMLAnchorElement>("a.ex-row-main")]
    .find((link) => new URL(link.href).pathname.endsWith(from))
    ?.closest<HTMLElement>(".ex-row");
  const root = document.documentElement;
  if (!row) {
    if (root.dataset.navDir === "shrink") root.dataset.navDir = "pop";
    return true;
  }
  const { top, bottom } = row.getBoundingClientRect();
  if (top < 0 || bottom > window.innerHeight)
    row.scrollIntoView({ block: "center" });
  growing(row, "shrink");
  return true;
}
