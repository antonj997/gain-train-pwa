import { useT } from "@/i18n/useT";
import { useBarbell } from "@/hooks/useBarbell";
import Sheet from "@/components/ui/Sheet";
import Switch from "@/components/ui/Switch";
import { BarChoice, PlateChips } from "@/components/workout/BarbellSetup";

/** "Skivor på stången": the bar, the plates at hand, and showing them or not. */
export default function BarbellSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useT();
  const [barbell, change] = useBarbell();
  return (
    <Sheet open={open} onClose={onClose} title={t("plates.title")}>
      {/* The number pad under the sheet stays open (NumberPad, onClick). */}
      <div className="barbell-sheet">
        <BarChoice barbell={barbell} onChange={change} />
        <div className="sheet-field">
          <span className="sheet-label" aria-hidden="true">
            {t("warmup.plates")}
          </span>
          <PlateChips barbell={barbell} onChange={change} />
        </div>
        <Switch
          label={t("plates.show")}
          hint={t("plates.showNote")}
          checked={barbell.show}
          onChange={(show) => change({ show })}
        />
      </div>
    </Sheet>
  );
}
