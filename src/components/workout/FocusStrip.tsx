import { List, Maximize } from "lucide-react";
import type { Exercise } from "@/data/model";
import { exerciseDisplayName } from "@/lib/exercise-name";
import type { WorkoutView } from "@/lib/focus-mode";
import { useT } from "@/i18n/useT";

/**
 * Under the workout's top bar: one bar per exercise, filled as its sets are
 * checked, and the switch between the list and the focus view. A tap on a bar
 * goes to that exercise.
 */
export default function FocusStrip({
  exercises,
  currentId,
  view,
  onView,
  onGo,
}: {
  exercises: readonly Exercise[];
  /** The exercise the focus view shows. */
  currentId: string | null;
  view: WorkoutView;
  onView: (view: WorkoutView) => void;
  onGo: (exerciseId: string) => void;
}) {
  const { t } = useT();
  return (
    <div className="focus-strip">
      <div className="focus-bars" role="group" aria-label={t("focus.progress")}>
        {exercises.map((ex) => {
          const done = ex.sets.filter((set) => set.done).length;
          return (
            <button
              key={ex.id}
              type="button"
              aria-current={ex.id === currentId ? "step" : undefined}
              aria-label={t("focus.goTo", {
                name: exerciseDisplayName(ex.exerciseId, ex.name),
                done,
                total: ex.sets.length,
              })}
              onClick={() => onGo(ex.id)}
            >
              <span className="focus-bar">
                <span
                  style={{
                    transform: `scaleX(${ex.sets.length ? done / ex.sets.length : 0})`,
                  }}
                />
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="text-button focus-switch"
        onClick={() => onView(view === "focus" ? "list" : "focus")}
      >
        {view === "focus" ? (
          <List size={18} aria-hidden="true" />
        ) : (
          <Maximize size={18} aria-hidden="true" />
        )}
        {t(view === "focus" ? "focus.list" : "focus.focus")}
      </button>
    </div>
  );
}
