import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { SPRING, playSpring } from "@/lib/motion";
import { capturePointer } from "@/lib/pointer-capture";

/** Let go this far down (px), or this fast (px/ms), and the page closes. */
const FAR = 90;
const FAST = 0.6;

/**
 * The handle over an exercise's page: a drag down moves the page with the
 * finger and closes it, back into the row it grew from. Short of that it
 * springs back. It is the back arrow's gesture, so it says nothing to a
 * screen reader.
 */
export default function PageGrab({ onClose }: { onClose: () => void }) {
  const handle = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y0: number; t0: number; dy: number }>();
  const page = () => handle.current?.parentElement ?? null;
  const at = (dy: number) =>
    `translateY(${dy}px) scale(${1 - Math.min(dy, 400) / 4000})`;
  const onMove = (event: ReactPointerEvent) => {
    const d = drag.current;
    if (d?.id !== event.pointerId) return;
    d.dy = Math.max(0, event.clientY - d.y0);
    const el = page();
    if (el) el.style.transform = d.dy ? at(d.dy) : "";
  };
  const onEnd = (event: ReactPointerEvent) => {
    const d = drag.current;
    if (d?.id !== event.pointerId) return;
    drag.current = undefined;
    if (!d.dy) return;
    const speed = d.dy / Math.max(1, event.timeStamp - d.t0);
    // The page stays where the finger left it: the shrink starts there.
    if (
      event.type === "pointerup" &&
      (d.dy > FAR || (speed > FAST && d.dy > 24))
    )
      return onClose();
    const el = page();
    if (el) el.style.transform = "";
    playSpring(el, SPRING.settle, d.dy, 0, (dy) => ({ transform: at(dy) }));
  };
  return (
    <div
      ref={handle}
      className="page-grab"
      aria-hidden="true"
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        drag.current = {
          id: event.pointerId,
          y0: event.clientY,
          t0: event.timeStamp,
          dy: 0,
        };
        capturePointer(event.currentTarget, event.pointerId);
      }}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
    />
  );
}
