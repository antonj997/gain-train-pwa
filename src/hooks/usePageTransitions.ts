import {
  useCallback,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type RefObject,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { appRoute, pageTransition } from "@/lib/page-transition";
import {
  animatePageEntry,
  backDirection,
  canViewTransition,
  expandFromRow,
  markPageEntering,
  navigateWithTransition,
  noteSettledPath,
  playMorphFallback,
  rememberRow,
  returnToRow,
  settlePageTransition,
} from "@/lib/view-transition";

/**
 * The page slides, in one place (Layout). A tap on an in-app link between the
 * tabs, Settings and Admin runs as a view transition; every other way the route
 * changes (back/forward, a navigation from code, no API) plays the fallback.
 * An exercise grows out of its row and shrinks back into it. A tab or sub-page
 * starts at the top; back from an exercise, the list is where it was.
 */
export function usePageTransitions(main: RefObject<HTMLElement>) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const previous = useRef(pathname);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = pathname;
    noteSettledPath(pathname);
    if (from === pathname) return;
    // Back to a list from an exercise: its scroll, and the row to shrink into.
    const returned =
      !!main.current && returnToRow(from, pathname, main.current);
    const handled = settlePageTransition(main.current);
    const direction = pageTransition(from, pathname);
    if (!direction) {
      // Train's running-workout card opening its workout, without view transitions.
      if (!handled && main.current) playMorphFallback(main.current);
      return;
    }
    if (!returned && window.scrollY) window.scrollTo(0, 0);
    const element = main.current;
    if (!element) return;
    // The cards' stagger would run inside the page that grows or shrinks.
    const morphs = ["expand", "shrink"].includes(
      document.documentElement.dataset.navDir ?? "",
    );
    if (!morphs) markPageEntering(element);
    if (!handled) animatePageEntry(element, direction);
  }, [pathname, main]);

  /** On the app shell: takes over plain taps on links that slide. */
  const onClickCapture = useCallback(
    (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.shiftKey
      )
        return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const route = appRoute(
        anchor.href,
        window.location.origin,
        import.meta.env.BASE_URL,
      );
      if (!route) return;
      const direction = pageTransition(previous.current, route.pathname);
      if (!direction) return;
      const row = route.pathname.startsWith("/exercise/")
        ? anchor.closest<HTMLElement>(".ex-row")
        : null;
      if (row) rememberRow(previous.current, route.pathname);
      if (!canViewTransition()) return;
      // The router's Link sees defaultPrevented and leaves the navigation to us.
      event.preventDefault();
      const go = () => navigate(route.to);
      if (row) expandFromRow(row, go);
      else navigateWithTransition(direction, go);
    },
    [navigate],
  );

  return { onClickCapture };
}

/** Back from a sub-page: to where it was opened from, or `fallback` on a fresh load. */
export function usePageBack(fallback: string) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return useCallback(() => {
    navigateWithTransition(backDirection(pathname), () => {
      if (window.history.state?.idx > 0) navigate(-1);
      else navigate(fallback);
    });
  }, [navigate, fallback, pathname]);
}
