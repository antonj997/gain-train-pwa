import { useEffect, useRef, useState } from "react";
import type { WorkoutSet } from "@/data/model";
import type { SetBadgeInfo } from "@/data/drops";

/** How long a press on the badge is held before the type choice opens. */
export const TYPE_HOLD_MS = 400;
/** A finger that moves further than this before then is a scroll or swipe. */
const SLOP_PX = 8;
/** How far up or down from where it pressed the finger can still choose. */
const SIDEWAYS_BAND_PX = 90;

export type SectionOption = {
  section: WorkoutSet["section"];
  badge: SetBadgeInfo;
};

/**
 * The set's badge: its number, or W, C or a drop arrow. It is a 44 px button
 * that opens the Set sheet; the coloured chip inside is smaller than the target.
 * When its number changes (a set above was deleted) the old one fades out as
 * the new one fades in, 120 ms.
 *
 * Held (`options`): a box opens above the row, clear of the thumb, with its
 * own type first, straight above the badge, and the other two to its right.
 * The finger slides sideways along the row; the badge in its column grows.
 * Letting go there picks it; letting go on its own type, or past the box's
 * ends, changes nothing. The Set sheet stays the way for a
 * keyboard.
 */
export default function SetBadge({
  badge,
  editing = false,
  locked = false,
  options = [],
  onPick,
  onClick,
}: {
  badge: SetBadgeInfo;
  /** The Set sheet is open for this set. */
  editing?: boolean;
  /**
   * A checked set in a live workout: the sheet waits until it is unchecked.
   * Not `disabled`, so a tap still lands and the row can say why.
   */
  locked?: boolean;
  /** The other types the hold offers; none for a drop. */
  options?: SectionOption[];
  onPick?: (section: WorkoutSet["section"]) => void;
  /** `fromKeyboard`: the press came from a keyboard or assistive technology. */
  onClick: (fromKeyboard: boolean) => void;
}) {
  const [shown, setShown] = useState<{ text: string; old: string | null }>({
    text: badge.text,
    old: null,
  });
  if (shown.text !== badge.text)
    setShown({ text: badge.text, old: shown.text });

  const button = useRef<HTMLButtonElement>(null);
  const [picking, setPicking] = useState(false);
  const [over, setOver] = useState<WorkoutSet["section"] | null>(null);
  const live = useRef({ options, onPick });
  live.current = { options, onPick };
  // The click that ends a hold is not a tap.
  const swallowClick = useRef(false);
  const canHold = options.length > 0 && !!onPick;
  // The set's own type, first in the box: its tone names it.
  const currentSection: WorkoutSet["section"] =
    badge.tone === "warmup" || badge.tone === "winddown"
      ? badge.tone
      : "working";

  // Native listeners: the row's swipe and the page's scroll listen natively
  // too, and iOS only stops a scroll for a cancelled touchmove.
  useEffect(() => {
    const el = button.current;
    if (!el || !canHold) return;
    let press: {
      id: number;
      x: number;
      y: number;
      timer: number;
      open: boolean;
    } | null = null;
    let hovered: WorkoutSet["section"] | null = null;
    const hover = (section: WorkoutSet["section"] | null) => {
      if (section === hovered) return;
      hovered = section;
      setOver(section);
    };
    // The box sits above the row, so the thumb never covers it: the choice
    // follows the finger sideways only. The badge whose column the finger is
    // in counts; further than half a badge past the box's ends, or far up
    // or down from the row, none does.
    const sectionAt = (x: number, y: number) => {
      if (!press || Math.abs(y - press.y) > SIDEWAYS_BAND_PX) return null;
      const options = [
        ...(el.parentElement?.querySelectorAll<HTMLElement>(
          "[data-pick-section]",
        ) ?? []),
      ];
      let best: { section: string; distance: number } | null = null;
      for (const option of options) {
        const box = option.getBoundingClientRect();
        const distance = Math.abs(x - (box.left + box.width / 2));
        if (distance <= box.width && (!best || distance < best.distance))
          best = { section: option.dataset.pickSection ?? "", distance };
      }
      return (best?.section as WorkoutSet["section"] | undefined) ?? null;
    };
    const finish = () => {
      if (press) window.clearTimeout(press.timer);
      // A release off the badge may send no click: let the next tap through.
      if (press?.open)
        window.setTimeout(() => (swallowClick.current = false), 300);
      press = null;
      hover(null);
      setPicking(false);
    };
    const down = (event: PointerEvent) => {
      if (!event.isPrimary || event.button > 0) return;
      press = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        open: false,
        timer: window.setTimeout(() => {
          if (!press) return;
          press.open = true;
          swallowClick.current = true;
          try {
            el.setPointerCapture(press.id);
          } catch {
            // The pointer is gone already; the release closes it.
          }
          setPicking(true);
          // The finger starts on the set's own type.
          hover(currentSection);
          navigator.vibrate?.(10);
        }, TYPE_HOLD_MS),
      };
    };
    const move = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return;
      if (!press.open) {
        // Moving first is a scroll or a swipe: no hold.
        if (
          Math.hypot(event.clientX - press.x, event.clientY - press.y) > SLOP_PX
        ) {
          window.clearTimeout(press.timer);
          press = null;
        }
        return;
      }
      // The choice has the finger: the row does not swipe.
      event.stopPropagation();
      hover(sectionAt(event.clientX, event.clientY));
    };
    const up = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return;
      if (press.open) {
        event.stopPropagation();
        const section = sectionAt(event.clientX, event.clientY);
        if (section && section !== currentSection)
          live.current.onPick?.(section);
      }
      finish();
    };
    const cancel = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return;
      finish();
    };
    // While the choice is open, the page does not scroll under the finger.
    const touchMove = (event: TouchEvent) => {
      if (press?.open) event.preventDefault();
    };
    // A long press is not the browser's menu.
    const menu = (event: Event) => event.preventDefault();
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("touchmove", touchMove, { passive: false });
    el.addEventListener("contextmenu", menu);
    return () => {
      if (press) window.clearTimeout(press.timer);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("touchmove", touchMove);
      el.removeEventListener("contextmenu", menu);
    };
  }, [canHold, currentSection]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`set-badge${editing ? " is-editing" : ""}${picking ? " is-holding" : ""}`}
        data-tone={badge.tone}
        aria-label={badge.label}
        aria-haspopup={locked ? undefined : "dialog"}
        aria-disabled={locked || undefined}
        onClick={(event) => {
          if (swallowClick.current) {
            swallowClick.current = false;
            return;
          }
          onClick(event.detail === 0);
        }}
      >
        <span className="set-badge-chip" aria-hidden="true">
          {shown.old === null ? (
            badge.text
          ) : (
            <>
              <span key={shown.text} className="set-badge-in">
                {badge.text}
              </span>
              <span
                className="set-badge-out"
                onAnimationEnd={() => setShown((s) => ({ ...s, old: null }))}
              >
                {shown.old}
              </span>
            </>
          )}
        </span>
      </button>
      {picking && (
        // Visual only: the Set sheet is the accessible way to change type.
        <span className="set-type-pick" aria-hidden="true">
          {[{ section: currentSection, badge }, ...options].map((option) => (
            <span
              key={option.section}
              className={
                "set-badge set-type-option" +
                (option.section === currentSection ? " is-current" : "") +
                (over === option.section ? " is-over" : "")
              }
              data-tone={option.badge.tone}
              data-pick-section={option.section}
            >
              <span className="set-badge-chip">{option.badge.text}</span>
            </span>
          ))}
        </span>
      )}
    </>
  );
}
