import { formatDecimal } from "@/i18n";
import { useT } from "@/i18n/useT";
import { BARS, PLATES } from "@/lib/warmup";
import { togglePlate, type Barbell } from "@/lib/barbell";
import Segmented from "@/components/ui/Segmented";

type Props = {
  barbell: Barbell;
  onChange: (change: Partial<Barbell>) => void;
};

/** The bar's weight: 20, 15 or 10 kg. */
export function BarChoice({ barbell, onChange }: Props) {
  const { t } = useT();
  return (
    <div className="sheet-field">
      <span className="sheet-label" aria-hidden="true">
        {t("warmup.bar")}
      </span>
      <Segmented<string>
        label={t("warmup.bar")}
        value={String(barbell.bar)}
        options={BARS.map((b) => ({ value: String(b), label: `${b} kg` }))}
        onChange={(value) => onChange({ bar: Number(value) })}
      />
    </div>
  );
}

/** The plates at hand, as chips; at least one stays. */
export function PlateChips({ barbell: { plates }, onChange }: Props) {
  const { t } = useT();
  return (
    <div
      className="filters warmup-plates"
      role="group"
      aria-label={t("warmup.plates")}
    >
      {PLATES.map((plate) => (
        <button
          key={plate}
          type="button"
          className="filter-chip"
          aria-pressed={plates.includes(plate)}
          onClick={() => onChange({ plates: togglePlate(plates, plate) })}
        >
          {formatDecimal(plate)}
        </button>
      ))}
    </div>
  );
}
