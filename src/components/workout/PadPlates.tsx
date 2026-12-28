import { Keyboard } from "lucide-react";
import { formatDecimal } from "@/i18n";
import { useT } from "@/i18n/useT";
import { useBarbell } from "@/hooks/useBarbell";
import { BARS, PLATES } from "@/lib/warmup";
import { togglePlate } from "@/lib/barbell";
import Segmented from "@/components/ui/Segmented";

/**
 * The number pad's plates view, in the keys' place and exactly as tall
 * (--pad-body-h): the plates your gym has, as discs to tap, the bar, and the
 * way back to the digits. The line above it (BarLoadRow) follows each tap.
 */
export default function PadPlates({ onBack }: { onBack: () => void }) {
  const { t } = useT();
  const [{ bar, plates }, change] = useBarbell();
  return (
    <div className="pad-plates">
      <div
        className="pad-plates-group"
        role="group"
        aria-label={t("plates.gym")}
      >
        <p className="pad-plates-label" aria-hidden="true">
          {t("plates.gym")}
        </p>
        <div className="pad-plates-discs">
          {PLATES.map((plate) => (
            <button
              key={plate}
              type="button"
              className="plate-disc"
              style={{
                borderColor: plates.includes(plate)
                  ? `var(--gt-plate-${String(plate).replace(".", "-")})`
                  : undefined,
              }}
              aria-pressed={plates.includes(plate)}
              aria-label={`${formatDecimal(plate)} kg`}
              onClick={() => change({ plates: togglePlate(plates, plate) })}
            >
              {formatDecimal(plate)}
            </button>
          ))}
        </div>
      </div>
      <div className="pad-plates-bar">
        <span className="pad-plates-label" aria-hidden="true">
          {t("warmup.bar")}
        </span>
        <Segmented<string>
          label={t("warmup.bar")}
          value={String(bar)}
          options={BARS.map((b) => ({ value: String(b), label: `${b} kg` }))}
          onChange={(value) => change({ bar: Number(value) })}
        />
      </div>
      <button
        type="button"
        className="number-pad-key is-step pad-plates-back"
        onClick={onBack}
      >
        <Keyboard size={20} strokeWidth={2} aria-hidden="true" />
        {t("plates.back")}
      </button>
    </div>
  );
}
