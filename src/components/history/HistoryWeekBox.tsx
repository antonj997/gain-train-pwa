import { memo } from "react";
import { Repeat2, Trash2 } from "lucide-react";
import Swipeable from "@/components/gestures/Swipeable";
import ExerciseAvatar from "@/components/items/ExerciseAvatar";
import RecordPill from "@/components/items/RecordPill";
import WorkoutRow from "@/components/items/WorkoutRow";
import UndoPlaceholder from "@/components/messages/UndoPlaceholder";
import MotionList from "@/components/motion/MotionList";
import type { WorkoutRecord } from "@/data/model";
import {
  RECORD_KINDS,
  rankedKindsText,
  recordBadgeText,
  type RecordBadge as RecordBadgeInfo,
  type RecordKind,
} from "@/data/record-rank";
import {
  isSportWorkout,
  nonSportSetCount,
  sportLine,
  type IsSportId,
} from "@/data/sport";
import type { useCardioFields } from "@/hooks/useCardioFields";
import type { useMessageState } from "@/hooks/useMessages";
import { exerciseDisplayName } from "@/lib/exercise-name";
import { historyScope, type HistoryWeek } from "@/lib/history-weeks";
import { countLabel, durationLabel } from "@/lib/labels";
import { interleave } from "@/lib/messages";
import { workoutTitle } from "@/lib/workout-name";
import { t } from "@/i18n";

type Props = {
  week: HistoryWeek;
  now: string;
  /** The search: a new one swaps the list, so its rows do not fold away. */
  query: string;
  undos: ReturnType<typeof useMessageState>["undos"];
  selectedDate: string | null;
  bests: ReadonlyMap<string, RecordBadgeInfo>;
  /** Each workout's record kinds, for its badge's words. */
  topKinds: ReadonlyMap<string, ReadonlySet<RecordKind>>;
  isSportId: IsSportId;
  fieldsFor: ReturnType<typeof useCardioFields>["fieldsFor"];
  // Stable callbacks, so a week that says the same skips a render.
  onOpen: (id: string) => void;
  onRepeat: (workout: WorkoutRecord) => void;
  onDelete: (workout: WorkoutRecord) => void;
};

/** One week of Calendar's "Gjort" list: its head with the sums, and its workouts. */
function HistoryWeekBox({
  week: { key: week, label, summary, beforePlan, items },
  now,
  query,
  undos,
  selectedDate,
  bests,
  topKinds,
  isSportId,
  fieldsFor,
  onOpen,
  onRepeat,
  onDelete,
}: Props) {
  return (
    <section aria-label={label}>
      <h2 className="group-title history-week-title">
        <span>
          {label}
          {beforePlan && ` · ${t("history.beforePlan")}`}
        </span>
        <span className="history-week-sum">
          {[
            countLabel(summary.workouts, "workout"),
            countLabel(summary.sets, "set"),
            summary.records > 0 &&
              t("history.recordCount", { count: summary.records }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </h2>
      <MotionList className="grouped" resetKey={query}>
        {interleave(
          items,
          undos.filter((u) => u.scope === historyScope(week)),
        ).map((slot) => {
          if (slot.kind === "undo")
            return (
              <UndoPlaceholder key={`u${slot.entry.id}`} entry={slot.entry} />
            );
          const r = slot.item;
          const w = r.payload;
          // A sport-only workout reads "1 h 30 min · 12 km" (§D13).
          const sport = isSportWorkout(w, isSportId);
          const meta = (
            sport
              ? [
                  w.date === now ? t("common.todayCap") : null,
                  sportLine(w, (id) => fieldsFor(id).distanceUnit),
                ]
              : [
                  w.date === now ? t("common.todayCap") : null,
                  w.duration !== null ? durationLabel(w.duration) : null,
                  countLabel(nonSportSetCount(w, isSportId), "set"),
                  w.exercises
                    .slice(0, 2)
                    .map((ex) => exerciseDisplayName(ex.exerciseId, ex.name))
                    .join(", ") || null,
                ]
          )
            .filter(Boolean)
            .join(" · ");
          return (
            <Swipeable
              key={r.id}
              className="swipe-row"
              actions={[
                {
                  key: "repeat",
                  label: t("swipe.repeat"),
                  icon: <Repeat2 size={18} aria-hidden="true" />,
                  onSelect: () => onRepeat(r),
                },
                {
                  key: "delete",
                  label: t("swipe.delete"),
                  icon: <Trash2 size={18} aria-hidden="true" />,
                  tone: "danger",
                  onSelect: () => onDelete(r),
                },
              ]}
            >
              <WorkoutRow
                date={w.date}
                selected={selectedDate === w.date}
                title={workoutTitle(w.name)}
                meta={meta}
                avatar={
                  sport ? (
                    <ExerciseAvatar exerciseId={w.exercises[0].exerciseId} />
                  ) : undefined
                }
                badge={
                  bests.has(r.id) ? (
                    <RecordBadge
                      badge={bests.get(r.id)!}
                      kinds={RECORD_KINDS.filter((kind) =>
                        topKinds.get(r.id)?.has(kind),
                      )}
                    />
                  ) : undefined
                }
                onClick={() => onOpen(r.id)}
              />
            </Swipeable>
          );
        })}
      </MotionList>
    </section>
  );
}

const sameWeek = (a: HistoryWeek, b: HistoryWeek) =>
  a.key === b.key &&
  a.label === b.label &&
  a.beforePlan === b.beforePlan &&
  a.summary.workouts === b.summary.workouts &&
  a.summary.sets === b.summary.sets &&
  a.summary.records === b.summary.records &&
  a.items.length === b.items.length &&
  a.items.every((item, i) => item === b.items[i]);

/** Every letter of a search lists the weeks anew; most hold the same workouts. */
export default memo(HistoryWeekBox, (a, b) => {
  for (const key of Object.keys(b) as (keyof Props)[])
    if (key !== "week" && key !== "query" && a[key] !== b[key]) return false;
  return sameWeek(a.week, b.week);
});

/** A workout row's one record badge: "2 records", muted when only estimates. */
function RecordBadge({
  badge,
  kinds,
}: {
  badge: RecordBadgeInfo;
  kinds: RecordKind[];
}) {
  const text = recordBadgeText(badge);
  return (
    <span title={rankedKindsText(kinds)}>
      <RecordPill small quiet={badge.quiet}>
        {text}
        <span className="sr-only">
          {": "}
          {badge.quiet ? t("records.countQuiet") : rankedKindsText(kinds)}
        </span>
      </RecordPill>
    </span>
  );
}
