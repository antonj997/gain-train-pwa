import { Link, useLocation, useNavigate } from "react-router-dom";
import { Play } from "lucide-react";
import { useData } from "@/contexts/useData";
import { labelSet, validSet, type WorkoutRecord } from "@/data/model";
import {
  doneSetCount,
  nextOpenSet,
  nextSetLabel,
  setCount,
} from "@/data/selectors";
import { useNow } from "@/hooks/useNow";
import { useWeightUnits } from "@/hooks/useWeightUnits";
import { useT } from "@/i18n/useT";
import { durationLabel } from "@/lib/labels";
import { workoutPath } from "@/lib/routes";
import { morphToWorkout } from "@/lib/view-transition";
import { workoutTitle } from "@/lib/workout-name";

/**
 * The running workout above the tab bar on Kalender, Framsteg, Bibliotek and
 * Settings (Train has its own card): its name and time, the next set, and a
 * thin line of checked sets. The whole bar opens the workout, growing into its
 * top bar as Train's card does, and Back there returns to this page.
 */
export default function LiveWorkoutBar({
  workout: { id, payload },
}: {
  workout: WorkoutRecord;
}) {
  const { t } = useT();
  const { state } = useData();
  const { unitFor } = useWeightUnits();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const now = useNow(true);
  // A workout deleted by a sync leaves with its bar.
  if (!state.records[id]) return null;
  const next = nextOpenSet(payload);
  const done = doneSetCount(payload);
  const total = setCount(payload);
  const value =
    next && validSet(next.set)
      ? labelSet(next.set, true, unitFor(next.exercise.exerciseId))
      : null;
  const from = { from: pathname + search };
  return (
    <Link
      to={workoutPath(id)}
      state={from}
      className="live-bar"
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        morphToWorkout(event.currentTarget, () =>
          navigate(workoutPath(id), { state: from }),
        );
      }}
    >
      <span className="live-bar-text">
        <span className="live-bar-head">
          <span className="sr-only">{t("live.open")}</span>
          <strong className="live-bar-title">
            {workoutTitle(payload.name)}
          </strong>
          <span className="live-bar-time">
            {durationLabel(
              Math.max(
                0,
                Math.floor((now - (payload.startedAt ?? now)) / 60000),
              ),
            )}
          </span>
        </span>
        <span className="live-bar-next">
          {next
            ? t("live.next", {
                set: [nextSetLabel(payload), value].filter(Boolean).join(", "),
              })
            : total > 0
              ? t("live.allDone")
              : t("live.empty")}
        </span>
      </span>
      <Play
        size={20}
        fill="currentColor"
        stroke="none"
        className="live-bar-play"
        aria-hidden="true"
      />
      {total > 0 && (
        <span className="live-bar-progress" aria-hidden="true">
          <i style={{ transform: `scaleX(${done / total})` }} />
        </span>
      )}
    </Link>
  );
}
