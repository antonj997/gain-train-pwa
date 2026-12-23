import { useState } from "react";
import Sheet from "@/components/ui/Sheet";
import Reveal from "@/components/motion/Reveal";
import { useT } from "@/i18n/useT";
import { formatDecimal } from "@/i18n";
import { useBarbell } from "@/hooks/useBarbell";
import { BarChoice, PlateChips } from "@/components/workout/BarbellSetup";
import { platesText, warmupLadder, type WarmupRow } from "@/lib/warmup";

/**
 * The warm-up ladder (v6 B6), from the Set sheet's "Lägg till uppvärmning":
 * the empty bar, 40, 60 and 80 % of the first working set, rounded to the
 * exercise's step, with the plates per side. The bar and the plates at hand
 * are kept on the device. Other equipment shows three rows and no plates.
 */
export default function WarmupSheet({
  open,
  onClose,
  name,
  workKg,
  workReps,
  step,
  barbell,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  /** The first working set's weight and reps. */
  workKg: number;
  workReps: number | null;
  /** The exercise's weight step in kg. */
  step: number;
  barbell: boolean;
  onAdd: (rows: WarmupRow[]) => void;
}) {
  const { t } = useT();
  const [barbellAtHand, changeBarbell] = useBarbell();
  const { bar, plates } = barbellAtHand;
  const [editPlates, setEditPlates] = useState(false);
  const rows = warmupLadder(workKg, step, bar, barbell, plates);
  const kg = (value: number) => formatDecimal(value);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("warmup.title", { name })}
      description={t("warmup.sub", {
        kg: kg(workKg),
        reps: workReps ?? "–",
      })}
    >
      {barbell && (
        <BarChoice barbell={barbellAtHand} onChange={changeBarbell} />
      )}
      <ul className="list warmup-list">
        {rows.map((row, i) => (
          <li key={i} className="row warmup-row">
            <span className="set-badge-chip warmup-badge" aria-hidden="true">
              {t("badge.warmupText")}
            </span>
            <span className="row-main">
              <span className="row-title">
                {t("warmup.row", { kg: kg(row.kg), reps: row.reps })}
              </span>
              {row.plates && (
                <span className="row-sub">
                  {row.emptyBar
                    ? t("warmup.emptyBar")
                    : row.plates.length
                      ? t("warmup.perSide", {
                          plates: platesText(row.plates, kg),
                        })
                      : t("warmup.noPlates")}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {barbell && (
        <>
          <p className="sheet-hint">
            {t("warmup.note", { plates: plates.map(kg).join(", ") })}{" "}
            <button
              type="button"
              className="text-link"
              aria-expanded={editPlates}
              onClick={() => setEditPlates((v) => !v)}
            >
              {t("warmup.changePlates")}
            </button>
          </p>
          <Reveal>
            {editPlates && (
              <PlateChips barbell={barbellAtHand} onChange={changeBarbell} />
            )}
          </Reveal>
        </>
      )}
      {!barbell && <p className="sheet-hint">{t("warmup.noteOther")}</p>}
      <button
        type="button"
        className="btn-primary btn-block"
        disabled={!rows.length}
        onClick={() => {
          onAdd(rows);
          onClose();
        }}
      >
        {t("warmup.add", { count: rows.length })}
      </button>
    </Sheet>
  );
}
