import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { formatDecimal } from "@/i18n";
import { useT } from "@/i18n/useT";
import { useBarbell } from "@/hooks/useBarbell";
import { barLoad } from "@/lib/barbell";
import { platesText } from "@/lib/warmup";
import BarbellDrawing from "@/components/workout/BarbellDrawing";
import BarbellSheet from "@/components/workout/BarbellSheet";

/**
 * What to load for the weight, as one row: the bar with its plates and "Per
 * sida: 25 + 15". A tap opens the bar and the plates at hand: in the number
 * pad's own keys' place (`expanded`, `onToggle`), elsewhere in a sheet.
 * Nothing when it is switched off.
 */
export default function BarLoadRow({
  kg,
  expanded = false,
  onToggle,
}: {
  kg: number | null;
  /** The number pad shows its plates view (PadPlates). */
  expanded?: boolean;
  /** Opens or closes that view, instead of the sheet. */
  onToggle?: () => void;
}) {
  const { t } = useT();
  const [barbell] = useBarbell();
  const [open, setOpen] = useState(false);
  const load = barLoad(kg, barbell);
  const text = !load
    ? t("plates.none")
    : load.kind === "light"
      ? t("plates.light", { kg: formatDecimal(barbell.bar) })
      : load.kind === "uneven"
        ? t("plates.uneven", { kg: formatDecimal(load.nearest) })
        : load.plates.length
          ? platesText(load.plates, (n) => formatDecimal(n))
          : t("plates.empty", { kg: formatDecimal(barbell.bar) });
  const perSide = load?.kind === "plates" && load.plates.length > 0;
  return (
    <>
      {barbell.show && (
        <button
          type="button"
          className="bar-load"
          aria-haspopup={onToggle ? undefined : "dialog"}
          aria-expanded={onToggle ? expanded : undefined}
          onClick={onToggle ?? (() => setOpen(true))}
        >
          <BarbellDrawing plates={load?.kind === "plates" ? load.plates : []} />
          <span className="bar-load-text" aria-live="polite">
            {perSide && <small>{t("plates.perSide")} </small>}
            {text}
          </span>
          <ChevronDown
            className="bar-load-chevron"
            size={18}
            strokeWidth={2}
            aria-hidden="true"
          />
        </button>
      )}
      {!onToggle && <BarbellSheet open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
