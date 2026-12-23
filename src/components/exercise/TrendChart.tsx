import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  axisLabel,
  bestPointIndex,
  niceTicks,
  volumeInThousands,
  type ChartPoint,
  type Metric,
  type OverviewKind,
} from "@/data/exercise-overview";
import { localizedDate } from "@/lib/dates";
import type { WeightUnit } from "@/lib/units";
import { t } from "@/i18n";

type Props = {
  points: readonly ChartPoint[];
  kind: OverviewKind;
  metric: Metric;
  /** The unit the points' loads are in. */
  unit?: WeightUnit;
  /** The selected point's index in `points`. */
  selected: number;
  onSelect: (index: number) => void;
  /** Names the chart for assistive technology. */
  label: string;
};

const LEFT = 44;
const RIGHT = 12;
const TOP = 12;
/** The line's band. */
const PLOT = 96;
/** Top set: the tallest bar, and the room above it for the reps. */
const BAR = 24;
const BAR_LABEL = 14;
const DATES = 18;
/** Sideways travel before a finger on the chart picks as it goes. */
const SCRUB_START = 8;

const shortDate = (date: string) =>
  localizedDate(date, { day: "numeric", month: "short" });

/**
 * The Overview's trend, drawn in SVG at the width it is given: a line over
 * the sessions with the best point outlined in warm, and for Top set the top
 * set's reps as small labelled bars under it. A tap picks the nearest
 * session, and a finger drawn along the chart picks each one it passes, with
 * a line down to the dates (an up or down drag scrolls the page); with the chart focused, the arrow keys, Home and End move
 * the selection. The caption under it (the parent's) says what is selected.
 */
export default function TrendChart({
  points,
  kind,
  metric,
  unit,
  selected,
  onSelect,
  label,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const scrub = useRef<{ id: number; x0: number; on: boolean } | null>(null);
  const dragged = useRef(false);
  const [scrubbing, setScrubbing] = useState(false);
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const measure = () => setWidth(Math.max(200, Math.round(node.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const combo = metric === "top";
  const height = TOP + PLOT + (combo ? 10 + BAR_LABEL + BAR : 8) + DATES;
  // Estimated 1RM: the line follows "Nuvarande 1RM" (the best of 30 days)
  // and each session's own value is a fainter point, so a calm session shows
  // as a dip in the points, not in the line.
  const trended = metric === "e1rm" && points.some((p) => p.trend !== null);
  const lineValue = (p: ChartPoint) =>
    trended ? p.trend : (p.value as number | null);
  const values = points.flatMap((p) =>
    p.trend !== null && trended ? [p.value, p.trend] : [p.value],
  );
  const min = Math.min(...values);
  const max = Math.max(...values);
  const flat = max - min < 1e-9;
  const pad = flat ? Math.max(1, Math.abs(max) * 0.1) : (max - min) * 0.14;
  const ticks = niceTicks(
    min - pad,
    max + pad,
    metric !== "top" && metric !== "e1rm" && metric !== "volume",
  );
  const lo = Math.min(min - pad, ...ticks);
  const hi = Math.max(max + pad, ...ticks);
  const inner = width - LEFT - RIGHT;
  const x = (i: number) =>
    LEFT +
    (points.length === 1 ? inner / 2 : (i / (points.length - 1)) * inner);
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * PLOT;
  const thousands = metric === "volume" && volumeInThousands(points);
  const best = bestPointIndex(points);
  // The line in runs: a session with no value for it (only easy sets in the
  // 30 days before) breaks it.
  const runs: string[][] = [];
  points.forEach((p, i) => {
    const v = lineValue(p);
    if (v === null) return void runs.push([]);
    if (!runs.length) runs.push([]);
    runs[runs.length - 1].push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  });
  const lines = runs.filter((run) => run.length > 0);
  const line = lines.flat();
  const base = TOP + PLOT;
  const spacing = points.length > 1 ? inner / (points.length - 1) : inner;
  const barWidth = Math.max(3, Math.min(14, spacing * 0.5));
  const barBase = base + 10 + BAR_LABEL + BAR;
  const maxBar = Math.max(1, ...points.map((p) => p.bar ?? 0));
  // Every bar is labelled while the labels fit; otherwise the selected one.
  const labelAll = spacing >= 16;

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    // The click that ends a drag: the drag already picked.
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    pickAt(event);
  };
  const pickAt = (event: MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width;
    const index =
      points.length === 1
        ? 0
        : Math.round(((px - LEFT) / inner) * (points.length - 1));
    const next = Math.max(0, Math.min(points.length - 1, index));
    if (next !== selected) onSelect(next);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    dragged.current = false;
    if (!event.isPrimary || event.button !== 0 || points.length < 2) return;
    scrub.current = { id: event.pointerId, x0: event.clientX, on: false };
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const s = scrub.current;
    if (!s || s.id !== event.pointerId) return;
    if (!s.on) {
      // touch-action: pan-y leaves sideways moves to the chart; an up or down
      // one becomes a scroll and ends here as a pointercancel.
      if (Math.abs(event.clientX - s.x0) < SCRUB_START) return;
      s.on = true;
      setScrubbing(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Without capture it follows inside the chart.
      }
    }
    pickAt(event);
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    const s = scrub.current;
    if (!s || s.id !== event.pointerId) return;
    scrub.current = null;
    if (!s.on) return;
    dragged.current = event.type === "pointerup";
    setScrubbing(false);
  };
  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const last = points.length - 1;
    const next =
      event.key === "ArrowLeft" || event.key === "ArrowDown"
        ? selected - 1
        : event.key === "ArrowRight" || event.key === "ArrowUp"
          ? selected + 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    onSelect(Math.max(0, Math.min(last, next)));
  };

  return (
    <div className="trend-chart" ref={box}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label={label}
        tabIndex={0}
        onClick={pick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
      >
        {ticks.map((tick) => (
          <g key={tick} aria-hidden="true">
            <line
              className="trend-grid"
              x1={LEFT}
              x2={width - RIGHT}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text
              className="trend-axis"
              x={LEFT - 6}
              y={y(tick) + 4}
              textAnchor="end"
            >
              {axisLabel(tick, kind, metric, { thousands, unit })}
            </text>
          </g>
        ))}
        {!combo && !trended && points.length > 1 && (
          <polygon
            className="trend-area"
            aria-hidden="true"
            points={`${x(0)},${base} ${line.join(" ")} ${x(points.length - 1)},${base}`}
          />
        )}
        {points.length > 1 && (
          <line
            className={"trend-guide" + (scrubbing ? " is-on" : "")}
            aria-hidden="true"
            x1={x(selected)}
            x2={x(selected)}
            y1={TOP}
            y2={height - DATES}
          />
        )}
        {lines.map((run, i) => (
          <polyline
            key={i}
            className="trend-line"
            aria-hidden="true"
            points={run.join(" ")}
          />
        ))}
        {combo && (
          <text
            className="trend-axis"
            aria-hidden="true"
            // Clear of the first bar, which is centred on the left edge.
            x={LEFT - barWidth / 2 - 4}
            y={barBase - 2}
            textAnchor="end"
          >
            {t("overview.repsAxis")}
          </text>
        )}
        {combo &&
          points.map((point, i) => {
            const h = 6 + ((point.bar ?? 0) / maxBar) * (BAR - 6);
            const on = i === selected;
            return (
              <g key={"bar" + point.workoutId} aria-hidden="true">
                <rect
                  className={"trend-bar" + (on ? " is-selected" : "")}
                  x={x(i) - barWidth / 2}
                  y={barBase - h}
                  width={barWidth}
                  height={h}
                  rx={Math.min(3, barWidth / 2)}
                />
                {(labelAll || on) && (
                  <text
                    className={"trend-bar-label" + (on ? " is-selected" : "")}
                    x={x(i)}
                    y={barBase - h - 4}
                    textAnchor="middle"
                  >
                    {point.bar}
                  </text>
                )}
              </g>
            );
          })}
        {/* The selected point last, so its neighbours never cover it. */}
        {[...points.keys()]
          .sort((a, b) => Number(a === selected) - Number(b === selected))
          .map((i) => ({ point: points[i], i }))
          .map(({ point, i }) => (
            <circle
              key={point.workoutId}
              aria-hidden="true"
              className={
                "trend-point" +
                (i === selected ? " is-selected" : "") +
                (i === best ? " is-best" : "") +
                (trended ? " is-session" : "")
              }
              cx={x(i)}
              cy={y(point.value)}
              r={i === selected ? 5.5 : 3.5}
            />
          ))}
        <text
          className="trend-axis"
          aria-hidden="true"
          x={points.length === 1 ? x(0) : LEFT}
          y={height - 4}
          textAnchor={points.length === 1 ? "middle" : "start"}
        >
          {shortDate(points[0].date)}
        </text>
        {points.length > 1 && (
          <text
            className="trend-axis"
            aria-hidden="true"
            x={width - RIGHT}
            y={height - 4}
            textAnchor="end"
          >
            {shortDate(points[points.length - 1].date)}
          </text>
        )}
      </svg>
    </div>
  );
}
