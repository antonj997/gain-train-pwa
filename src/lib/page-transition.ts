/**
 * Which way a page slides when the route changes. Pure, so it is tested; the
 * view transition and its fallback live in src/lib/view-transition.ts.
 *
 * - "right": a tab to the right of the current one. The new page enters from
 *   the right; the old one drifts left and fades.
 * - "left": the mirror image, for a tab to the left.
 * - "push": into a sub-page (Settings, Admin, an exercise, a tab's subscreen
 *   such as Goals, Plan or Shared routines). The new page enters from the right.
 * - "pop": back out of one. The old page slides away to the right.
 */
export type NavDirection = "left" | "right" | "push" | "pop";

/** The bottom navigation's routes, left to right. */
export const TAB_PATHS = ["/", "/history", "/progress", "/library"] as const;

/**
 * Sub-pages, by how many levels they sit below the tabs. A tab's subscreens
 * (Progress → Goals, Library → Plan and Shared routines) keep their tab lit in
 * the bar but slide like any sub-page. The plans list sits one level below a
 * plan's status page (/library/plan/<id>), which the Calendar plan card opens and
 * which links to the list.
 */
const SUB_PAGES: Record<string, number> = {
  "/settings": 1,
  "/settings/admin": 2,
  "/progress/goals": 1,
  "/library/plan": 2,
  "/library/shared": 1,
};

/** "/history/" and "/history" are the same route. */
function normalise(pathname: string) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") || "/" : pathname;
}

/** The tab a route belongs to (0 = Train … 3 = Library), or -1 for none. */
export function tabIndex(pathname: string): number {
  const path = normalise(pathname);
  // v6 D2 (R4-2): an exercise's page marks Bibliotek, wherever it was opened from.
  if (path.startsWith("/exercise/")) return TAB_PATHS.indexOf("/library");
  return TAB_PATHS.findIndex((tab) =>
    tab === "/" ? path === "/" : path === tab || path.startsWith(tab + "/"),
  );
}

/** Sub-pages with an id, such as /exercise/<id>, by their prefix. */
const SUB_PAGE_PREFIXES: Record<string, number> = {
  "/exercise/": 1,
  "/library/plan/": 1,
};

/** 0 for a tab, 1 for Settings, an exercise, a plan's status or a subscreen, 2 for Admin and the plans list; null for any other route (the workout, sign-in, not found). */
export function routeDepth(pathname: string): number | null {
  const path = normalise(pathname);
  if (path in SUB_PAGES) return SUB_PAGES[path];
  if (TAB_PATHS.includes(path as (typeof TAB_PATHS)[number])) return 0;
  const prefix = Object.keys(SUB_PAGE_PREFIXES).find(
    (start) => path.startsWith(start) && path.length > start.length,
  );
  if (prefix) return SUB_PAGE_PREFIXES[prefix];
  return null;
}

/** How to animate a move from one route to another, or null for none. */
export function pageTransition(from: string, to: string): NavDirection | null {
  const a = normalise(from);
  const b = normalise(to);
  if (a === b) return null;
  const fromDepth = routeDepth(a);
  const toDepth = routeDepth(b);
  if (fromDepth === null || toDepth === null) return null;
  if (toDepth > fromDepth) return "push";
  if (toDepth < fromDepth) return "pop";
  if (fromDepth > 0) return null;
  const fromTab = tabIndex(a);
  const toTab = tabIndex(b);
  if (fromTab === toTab) return null;
  return toTab > fromTab ? "right" : "left";
}

/**
 * The in-app route a link points to, without the app's base path, or null
 * when the link leaves the app (another origin, or outside the base).
 */
export function appRoute(
  href: string,
  origin: string,
  base: string,
): { pathname: string; to: string } | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const prefix = base.endsWith("/") ? base.slice(0, -1) : base;
  if (
    prefix &&
    url.pathname !== prefix &&
    !url.pathname.startsWith(prefix + "/")
  )
    return null;
  const pathname = url.pathname.slice(prefix.length) || "/";
  return { pathname, to: pathname + url.search + url.hash };
}
