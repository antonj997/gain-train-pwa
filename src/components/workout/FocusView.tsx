import {
  useContext,
  useLayoutEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Check, Info, Minus, Plus } from "lucide-react";
import { labelSet, type Exercise, type WorkoutSet } from "@/data/model";
import { isDrop, setBadge } from "@/data/drops";
import { previousResult, type LastSession } from "@/data/workouts";
import { exerciseDisplayName } from "@/lib/exercise-name";
import { headingRange } from "@/lib/exercise-heading";
import {
  focusOffset,
  openingSet,
  swipeStep,
  type FocusSpot,
} from "@/lib/focus-mode";
import { loadKeyOf } from "@/lib/load-keys";
import { MOTION, EASE, SPRING, play, playSpring } from "@/lib/motion";
import { padFields, stepPadValue, type PadField } from "@/lib/number-pad";
import { capturePointer } from "@/lib/pointer-capture";
import { changeSetNumber, getSetInputText } from "@/lib/set-input";
import { fillFrom, type FillSource } from "@/lib/set-target";
import { decideAxis } from "@/lib/swipe";
import { fromUnit, toUnit, type WeightUnit } from "@/lib/units";
import { formatDecimal } from "@/i18n";
import { useT } from "@/i18n/useT";
import BarLoadRow from "@/components/workout/BarLoadRow";
import { NumberPadContext } from "@/components/workout/number-pad-context";
import { playStep } from "@/components/workout/set-motion";
import "@/styles/focus.css";

/** What a panel needs to know about its exercise. */
export type FocusFacts = {
  lastSession?: LastSession;
  unit: WeightUnit;
  /** The exercise's weight step in kg. */
  step: number;
  barbell: boolean;
  /** "Skivstång ±2,5": the equipment and its step. */
  equipment: string;
  askRir: boolean;
  note?: string;
  planNote?: string;
  /** The fatigue row, as on the list's card. */
  fatigue?: ReactNode;
};

type PanelProps = {
  exercise: Exercise;
  setId: string | null;
  facts: FocusFacts;
  targets: ReadonlyMap<string, { text: string; source: FillSource }>;
  changeSet: (setId: string, edit: (set: WorkoutSet) => WorkoutSet) => void;
  onPick: (setId: string) => void;
  onAddSet: (exercise: Exercise) => void;
  onShowExercise: (exerciseId: string) => void;
};

/** One number with − and + at its sides; a tap on the number opens the pad. */
function Stepper({
  set,
  field,
  facts,
  changeSet,
}: {
  set: WorkoutSet;
  field: "weight" | "reps";
  facts: FocusFacts;
  changeSet: PanelProps["changeSet"];
}) {
  const { t } = useT();
  const pad = useContext(NumberPadContext);
  const number = useRef<HTMLButtonElement>(null);
  const { unit } = facts;
  const stored = set[field];
  const shown =
    stored === null || field === "reps" ? stored : toUnit(stored, unit);
  const text =
    getSetInputText(set, field) ?? (shown === null ? "" : formatDecimal(shown));
  const key = loadKeyOf(set);
  const sign =
    field === "reps" || !text
      ? ""
      : key === "assisted"
        ? "−"
        : key === "bwplus"
          ? "+"
          : "";
  const name = t(field === "weight" ? "focus.weight" : "focus.reps");
  const step = (direction: 1 | -1) => {
    const next = stepPadValue(shown, direction, field, unit, facts.step);
    changeSet(set.id, (s) =>
      changeSetNumber(
        s,
        field,
        next !== null && field === "weight" ? fromUnit(next, unit) : next,
      ),
    );
    playStep(number.current, direction);
  };
  const button = (direction: 1 | -1) => (
    <button
      type="button"
      className="focus-step"
      aria-label={t(direction > 0 ? "focus.more" : "focus.less", { name })}
      disabled={set.done}
      // Several presses in a row keep the pad open, if it is.
      data-pad-keep=""
      onClick={() => step(direction)}
    >
      {direction > 0 ? (
        <Plus size={26} aria-hidden="true" />
      ) : (
        <Minus size={26} aria-hidden="true" />
      )}
    </button>
  );
  return (
    <div className="focus-stepper">
      {button(-1)}
      <button
        ref={number}
        type="button"
        className="focus-number"
        data-pad-field={field}
        // The pad types it: nothing here brings up the phone's keyboard.
        inputMode="none"
        disabled={set.done}
        aria-label={`${name}: ${text ? sign + text : t("focus.empty")} ${field === "weight" ? unit : ""}`}
        onClick={() => pad?.open(set.id, field as PadField)}
      >
        <span className="focus-digits">{text ? sign + text : "–"}</span>
        <small>{field === "weight" ? unit : t("focus.repsUnit")}</small>
      </button>
      {button(1)}
    </div>
  );
}

function FocusPanel({
  exercise: ex,
  setId,
  facts,
  targets,
  changeSet,
  onPick,
  onAddSet,
  onShowExercise,
}: PanelProps) {
  const { t } = useT();
  const pad = useContext(NumberPadContext);
  const { sets } = ex;
  const name = exerciseDisplayName(ex.exerciseId, ex.name);
  const index = sets.findIndex((s) => s.id === setId);
  const set = index < 0 ? null : sets[index];
  const prior = previousResult(facts.lastSession?.sets ?? [], sets, index);
  const goal = set && !set.done ? targets.get(set.id) : undefined;
  const source = goal?.source ?? (set?.done ? undefined : prior);
  const fields = set ? padFields(set, facts.askRir) : [];
  // Nothing to fill in once the set says what it would be filled with.
  const filled =
    !set || !source || fillFrom(set, source) === set
      ? true
      : set.weight === (source.weight ?? set.weight) &&
        set.reps === (source.reps ?? set.reps);
  const meta = [facts.equipment, headingRange(ex.repRange)]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="focus-panel">
      <div className="focus-head">
        <h2>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => onShowExercise(ex.exerciseId)}
          >
            {name}
            <Info size={18} aria-hidden="true" />
          </button>
        </h2>
        {meta && <p>{meta}</p>}
        {prior && (
          <p>
            {t("focus.previous", { value: labelSet(prior, true, facts.unit) })}
          </p>
        )}
        {facts.planNote && <p>{facts.planNote}</p>}
        {facts.note && <p className="focus-note">{facts.note}</p>}
      </div>
      {facts.fatigue}
      {set && (
        <div className="focus-set" data-set-id={set.id} data-done={set.done}>
          {(["weight", "reps"] as const)
            .filter((field) => fields.includes(field))
            .map((field) => (
              <Stepper
                key={field}
                set={set}
                field={field}
                facts={facts}
                changeSet={changeSet}
              />
            ))}
          {fields.includes("rir") && (
            <button
              type="button"
              className="focus-rir"
              data-pad-field="rir"
              inputMode="none"
              onClick={() => pad?.open(set.id, "rir")}
            >
              {t("focus.rir")}
              <strong>{set.rir ?? "–"}</strong>
            </button>
          )}
          {!filled && source && (
            <button
              type="button"
              className="text-button focus-fill"
              data-pad-keep=""
              aria-label={
                goal ? t("focus.fill", { value: goal.text }) : undefined
              }
              onClick={() => changeSet(set.id, (s) => fillFrom(s, source))}
            >
              {goal ? goal.text : t("focus.fillPrevious")}
            </button>
          )}
        </div>
      )}
      {facts.barbell && set && <BarLoadRow kg={set.weight} />}
      <div className="focus-sets" role="group" aria-label={t("focus.sets")}>
        {sets.map((s, i) => {
          const badge = setBadge(sets, i);
          const label = labelSet(s, true, facts.unit);
          return (
            <button
              key={s.id}
              type="button"
              className={
                "focus-chip" +
                (s.done ? " is-done" : "") +
                (isDrop(s) ? " is-drop" : "")
              }
              aria-pressed={s.id === setId}
              aria-label={`${badge.short}, ${label}${s.done ? ", " + t("focus.done") : ""}`}
              onClick={() => onPick(s.id)}
            >
              {s.done ? (
                <Check size={16} strokeWidth={3} aria-hidden="true" />
              ) : (
                <span className="focus-chip-badge">{badge.text}</span>
              )}
              {s.reps === null && s.weight === null ? "–" : label}
            </button>
          );
        })}
        <button
          type="button"
          className="focus-chip is-add"
          onClick={() => onAddSet(ex)}
        >
          <Plus size={16} aria-hidden="true" />
          {t("focus.addSet")}
        </button>
      </div>
    </div>
  );
}

/**
 * The workout one set at a time: the exercise's name, two large numbers with
 * − and +, the loaded bar and the exercise's sets as chips. The check sits in
 * the dock, always in the same place (FocusAction). A sideways swipe follows
 * the finger to the exercise before or after; the bars above it do the same
 * with a tap. An exercise that is not counted in reps shows the list's card.
 */
export default function FocusView({
  exercises,
  spot,
  onSpot,
  factsOf,
  cardFor,
  ...panel
}: Omit<PanelProps, "exercise" | "setId" | "facts" | "onPick"> & {
  exercises: readonly Exercise[];
  spot: FocusSpot;
  onSpot: (spot: FocusSpot) => void;
  factsOf: (exercise: Exercise) => FocusFacts;
  /** The list's card, for an exercise the two numbers cannot show. */
  cardFor: (exercise: Exercise) => ReactNode | null;
}) {
  const index = exercises.findIndex((ex) => ex.id === spot.exerciseId);
  const view = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    x0: number;
    y0: number;
    axis: "pending" | "x" | "y";
    dx: number;
    samples: { x: number; t: number }[];
  } | null>(null);
  // Where the finger let go, for the slide that follows.
  const from = useRef(0);
  const swallow = useRef(false);

  // Another exercise slides in from its side, from where the finger was.
  const before = useRef(index);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = index;
    if (was === index || was < 0) return;
    const width = view.current?.offsetWidth ?? 0;
    const start = from.current + (index > was ? width : -width);
    from.current = 0;
    if (track.current) track.current.style.transform = "";
    play(
      track.current,
      [{ transform: `translateX(${start}px)` }, { transform: "none" }],
      { duration: MOTION.sheetIn, easing: EASE.sheet },
    );
    window.scrollTo(0, 0);
  }, [index]);

  const go = (to: number) => {
    const ex = exercises[to];
    if (ex) onSpot({ exerciseId: ex.id, setId: openingSet(ex) });
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // The screen's edge is the phone's own "back".
    if (!event.isPrimary || event.button !== 0 || event.clientX < 24) return;
    drag.current = {
      id: event.pointerId,
      x0: event.clientX,
      y0: event.clientY,
      axis: "pending",
      dx: 0,
      samples: [],
    };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.x0;
    if (d.axis === "pending") {
      d.axis = decideAxis(dx, event.clientY - d.y0);
      if (d.axis === "y") drag.current = null;
      if (d.axis !== "x") return;
      capturePointer(event.currentTarget, event.pointerId);
    }
    d.samples = [
      ...d.samples.slice(-5),
      { x: event.clientX, t: event.timeStamp },
    ];
    d.dx = focusOffset(dx, {
      first: index === 0,
      last: index === exercises.length - 1,
      width: view.current?.offsetWidth ?? 1,
    });
    if (track.current)
      track.current.style.transform = `translate3d(${d.dx}px, 0, 0)`;
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    if (d.axis !== "x") return;
    // The click a drag ends with is the drag's.
    swallow.current = true;
    window.setTimeout(() => (swallow.current = false), 60);
    const recent = d.samples.filter((s) => event.timeStamp - s.t <= 80);
    const velocity =
      recent.length > 1
        ? (recent[recent.length - 1].x - recent[0].x) /
          Math.max(1, recent[recent.length - 1].t - recent[0].t)
        : 0;
    const step = event.type === "pointerup" ? swipeStep(d.dx, velocity) : 0;
    if (step && exercises[index + step]) {
      from.current = d.dx;
      go(index + step);
      return;
    }
    if (track.current) track.current.style.transform = "";
    playSpring(track.current, SPRING.settle, d.dx, 0, (x) => ({
      transform: `translateX(${x}px)`,
    }));
  };

  return (
    <div
      ref={view}
      className="focus-view"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={(event) => {
        if (!swallow.current) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div ref={track} className="focus-track">
        {exercises.map((ex, i) => {
          // Only the exercises a swipe can reach are drawn.
          if (Math.abs(i - index) > 1) return null;
          const here = i === index;
          return (
            <div
              key={ex.id}
              className="focus-slide"
              data-side={i < index ? "before" : i > index ? "after" : undefined}
              aria-hidden={here ? undefined : true}
              // React 18 has no `inert` prop: an empty attribute sets it.
              {...(here ? {} : { inert: "" })}
            >
              {cardFor(ex) ?? (
                <FocusPanel
                  {...panel}
                  exercise={ex}
                  setId={here ? spot.setId : openingSet(ex)}
                  facts={factsOf(ex)}
                  onPick={(setId) => onSpot({ exerciseId: ex.id, setId })}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The focus view's check, in the dock under the rest: "Klar med set 2", or
 * "Ångra set 2" for a checked one. The number pad's own check presses it.
 */
export function FocusAction({
  setId,
  name,
  done,
  ready,
  onToggle,
}: {
  setId: string;
  /** "set 2" */
  name: string;
  done: boolean;
  ready: boolean;
  onToggle: () => void;
}) {
  const { t } = useT();
  return (
    <div className="focus-action" data-set-id={setId}>
      <button
        type="button"
        className={`${done ? "btn-secondary" : "btn-primary"} focus-check`}
        // Pressed too early it says what is missing.
        aria-disabled={ready ? undefined : true}
        onClick={onToggle}
      >
        {!done && <Check size={24} strokeWidth={2.6} aria-hidden="true" />}
        {t(done ? "focus.undo" : "focus.check", { set: name })}
      </button>
    </div>
  );
}
