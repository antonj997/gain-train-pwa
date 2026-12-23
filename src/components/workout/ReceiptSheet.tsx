import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, Trophy, Undo2 } from "lucide-react";
import type { Muscle } from "@/data/muscles";
import type { MuscleSets } from "@/data/muscle-map";
import { useMapFigure } from "@/hooks/useMapFigure";
import type { FinishRecordLine } from "@/lib/finish-summary";
import { EASE, MOTION, SPRING, play, playSpring } from "@/lib/motion";
import { workoutMapFills } from "@/lib/muscle-figure";
import { WORKOUT_NOTE_MAX } from "@/lib/workout-note";
import Sheet from "@/components/ui/Sheet";
import MuscleMap from "@/components/muscles/MuscleMap";
import { FinishStats } from "@/components/workout/FinishSheet";
import { useT } from "@/i18n/useT";
import { reducedMotion } from "@/hooks/useMessages";

/** Records shown one by one; the rest are counted. */
const MAX_RECORDS = 4;
/** The note is saved this long after the last key, and on the way out. */
const NOTE_SAVE_MS = 600;

export type Receipt = {
  /** The workout's name as saved. */
  name: string;
  /** The first workout ever finished. */
  first: boolean;
  /** "2 av 2 pass den här veckan". */
  week: string;
  /** Its hard sets per muscle, and the muscles a sport in it trained. */
  muscles: MuscleSets;
  trained: ReadonlySet<Muscle>;
  records: readonly FinishRecordLine[];
  done: number;
  volumeKg: number;
  /** Kilograms more (or less) than the last time, when there was one. */
  volumeDelta: number | null;
  minutes: number | null;
  note: string;
  plan?: { id: string; name: string };
};

/** The map with this workout's muscles lighting up from the feet and up. */
function LitMap({ muscles, trained }: Pick<Receipt, "muscles" | "trained">) {
  const [figure] = useMapFigure();
  const [{ fills, rank }] = useState(() => workoutMapFills(muscles, trained));
  const lit = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (reducedMotion()) return;
    play(
      lit.current,
      [{ clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0 0 0 0)" }],
      {
        duration: MOTION.sheen,
        delay: MOTION.sheetIn,
        easing: EASE.out,
        fill: "backwards",
      },
    );
  }, []);
  return (
    <div className="muscle-map is-compact receipt-map">
      <MuscleMap fills={{}} figure={figure} />
      <div ref={lit} className="receipt-map-lit">
        <MuscleMap fills={fills} rank={rank} figure={figure} />
      </div>
    </div>
  );
}

/**
 * The receipt of a workout that has just been saved: its name and place in
 * the week, the muscles it trained lighting up on the map, three numbers with
 * the volume against last time, each record in a row of its own, a note, the
 * way to the plan, and "Ångra och fortsätt logga", which makes it a running
 * workout again.
 */
export default function ReceiptSheet({
  receipt,
  busy,
  onNote,
  onPlan,
  onUndo,
  onDone,
}: {
  receipt: Receipt;
  busy: boolean;
  /** Saves the note on the finished workout. */
  onNote: (note: string) => void;
  onPlan: () => void;
  /** Takes the note along, as typed so far. */
  onUndo: (note: string) => void;
  /** Klar, or closing: back to Train. */
  onDone: () => void;
}) {
  const { t } = useT();
  const [note, setNote] = useState(receipt.note);
  const savedNote = useRef(receipt.note);
  const saveNote = () => {
    if (note === savedNote.current) return;
    savedNote.current = note;
    onNote(note);
  };
  const saveRef = useRef(saveNote);
  saveRef.current = saveNote;
  useEffect(() => {
    const timer = window.setTimeout(() => saveRef.current(), NOTE_SAVE_MS);
    return () => window.clearTimeout(timer);
  }, [note]);
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    list.current?.querySelectorAll("li").forEach((row, i) =>
      playSpring(
        row,
        SPRING.record,
        0.9,
        1,
        (v) => ({
          transform: `scale(${v})`,
          opacity: Math.min(1, Math.max(0, (v - 0.9) * 10)),
        }),
        {
          delay: MOTION.sheetIn + MOTION.sheen / 2 + i * MOTION.tick,
          fill: "backwards",
          duration: MOTION.reward,
        },
      ),
    );
  }, []);
  const { first, plan, records } = receipt;
  const shown = records.slice(0, MAX_RECORDS);
  const hasMap =
    Object.keys(receipt.muscles).length > 0 || receipt.trained.size > 0;
  const leave = (then: () => void) => () => {
    saveNote();
    then();
  };
  return (
    <Sheet
      open
      onClose={leave(onDone)}
      title={
        first
          ? t("finish.firstSaved")
          : t("receipt.title", { name: receipt.name })
      }
      description={
        first ? t("finish.firstSub") : t("receipt.sub", { week: receipt.week })
      }
      size="full"
      className="receipt-sheet"
    >
      {hasMap && <LitMap muscles={receipt.muscles} trained={receipt.trained} />}
      <FinishStats
        done={receipt.done}
        volumeKg={receipt.volumeKg}
        volumeDelta={receipt.volumeDelta}
        minutes={receipt.minutes}
        sheen
      />
      {shown.length > 0 && (
        <ul ref={list} className="receipt-records">
          {shown.map((record) => (
            <li key={record.text}>
              <Trophy size={18} strokeWidth={2.25} aria-hidden="true" />
              <span>
                <strong>{record.text}</strong>
                <small>
                  {record.previous
                    ? t("receipt.record", { value: record.previous })
                    : t("receipt.firstRecord")}
                </small>
              </span>
              {record.gain && <b>{record.gain}</b>}
            </li>
          ))}
          {records.length > shown.length && (
            <li className="receipt-more">
              {t("finish.recordMore", {
                count: records.length - shown.length,
              })}
            </li>
          )}
        </ul>
      )}
      <label className="finish-note-field">
        <span>{t("finish.note")}</span>
        <textarea
          className="finish-note"
          rows={2}
          maxLength={WORKOUT_NOTE_MAX}
          placeholder={t("finish.notePlaceholder")}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          onBlur={saveNote}
        />
      </label>
      {plan && (
        <button
          type="button"
          className="btn-secondary btn-block"
          disabled={busy}
          onClick={leave(onPlan)}
        >
          <CalendarDays size={18} aria-hidden="true" />
          {t("finish.showPlan", { plan: plan.name })}
        </button>
      )}
      <button
        type="button"
        className="btn-quiet btn-block"
        disabled={busy}
        onClick={() => {
          // The note goes with the workout, not onto the finished one.
          savedNote.current = note;
          onUndo(note);
        }}
      >
        <Undo2 size={18} aria-hidden="true" />
        {t("receipt.undo")}
      </button>
      <div className="sheet-footer">
        <button
          type="button"
          className="btn-primary btn-block"
          disabled={busy}
          onClick={leave(onDone)}
        >
          {t("finish.done")}
        </button>
      </div>
    </Sheet>
  );
}
