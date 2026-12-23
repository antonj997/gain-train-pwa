import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import Reveal from "@/components/motion/Reveal";
import type { WorkoutType } from "@/lib/workout-type";
import { countLabel } from "@/lib/labels";
import { useT } from "@/i18n/useT";

/**
 * What the calendar's colours mean, under both views. Folded it is one line,
 * the types' colours and names; opened, each type has a row with its share as
 * a bar and its number of workouts in the period shown. A tap on a row holds
 * that type out in the calendar, and one more lets it go.
 */
export default function TypeMenu({
  kinds,
  only,
  onOnly,
}: {
  kinds: readonly { type: WorkoutType; count: number }[];
  only: WorkoutType | null;
  onOnly: (type: WorkoutType | null) => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  const most = Math.max(...kinds.map(({ count }) => count));
  return (
    <div className="type-menu">
      <button
        type="button"
        className="type-menu-toggle"
        aria-expanded={open}
        aria-controls={id}
        aria-label={t("history.types")}
        onClick={() => {
          // Folded there is nothing that says a type is held out.
          if (open) onOnly(null);
          setOpen(!open);
        }}
      >
        {open ? (
          <span className="type-menu-title">{t("history.types")}</span>
        ) : (
          <span className="type-menu-legend">
            {kinds.map(({ type }) => (
              <span key={type}>
                <span className={`legend-mark type-${type}`} />
                {t(`workoutType.${type}`)}
              </span>
            ))}
          </span>
        )}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id={id}>
        <Reveal>
          {open && (
            <ul className="type-rows">
              {kinds.map(({ type, count }) => (
                <li key={type}>
                  <button
                    type="button"
                    className={`type-row type-${type}`}
                    aria-pressed={only === type}
                    aria-label={`${t(`workoutType.${type}`)}, ${countLabel(count, "workout")}`}
                    onClick={() => onOnly(only === type ? null : type)}
                  >
                    <span className="legend-mark" />
                    <span className="type-row-name">
                      {t(`workoutType.${type}`)}
                    </span>
                    <span className="type-row-bar">
                      <span style={{ width: `${(count / most) * 100}%` }} />
                    </span>
                    <span className="type-row-count">{count}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Reveal>
      </div>
    </div>
  );
}
