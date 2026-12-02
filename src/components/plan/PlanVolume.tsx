import { useMemo, useState } from "react";
import { Check, ChevronRight, TriangleAlert } from "lucide-react";
import MuscleVolumeCard from "@/components/muscles/MuscleVolumeCard";
import { useData } from "@/contexts/useData";
import type { Plan, Routine } from "@/data/model";
import { coachSuggestions, type CoachSuggestion } from "@/data/coach";
import { musclesLookup } from "@/data/exercise-muscles";
import {
  muscleVolume,
  planWeekVolume,
  routinesById,
  weekDoneVolume,
  weekSportMuscles,
} from "@/data/muscle-volume";
import { currentPlanWeek } from "@/data/plan-status";
import { gapMuscleText, planGaps } from "@/data/plan-gaps";
import { notify } from "@/lib/message-store";
import { gapLead, weekdaysText } from "@/lib/volume-text";
import { t } from "@/i18n";
import { useT } from "@/i18n/useT";

/** The id the warning's "Se volymen" scrolls to. */
export const PLAN_VOLUME_ID = "plan-volume";

/** This plan week's done and planned hard sets per muscle. */
function usePlanWeek(plan: Plan, today: string) {
  const { state } = useData();
  const musclesOf = useMemo(
    () => musclesLookup(state.records),
    [state.records],
  );
  const planned = useMemo(
    () =>
      planWeekVolume(
        plan,
        state.records,
        currentPlanWeek(plan, today),
        musclesOf,
      ),
    [plan, state.records, today, musclesOf],
  );
  const done = useMemo(
    () => weekDoneVolume(state.records, today, musclesOf),
    [state.records, today, musclesOf],
  );
  // v6 §D13: the week's sports, on the map but not in the numbers.
  const trained = useMemo(
    () => weekSportMuscles(state.records, today, musclesOf),
    [state.records, today, musclesOf],
  );
  return { planned, done, trained, musclesOf };
}

/**
 * Plan status' warning row (v6 F2): the patterns the plan's week leaves out
 * and the main muscles it plans 0 sets for, with "Se volymen", which
 * scrolls to the volume card.
 */
export function PlanGapWarning({ plan, today }: { plan: Plan; today: string }) {
  useT();
  const { planned } = usePlanWeek(plan, today);
  const gaps = planGaps(planned);
  if (!gaps || !Object.keys(planned).length) return null;
  const lead = gapLead(gaps, "status");
  const see = () =>
    document.getElementById(PLAN_VOLUME_ID)?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  return (
    <div className="coach-box plan-gap-warning" role="note">
      <TriangleAlert size={18} aria-hidden="true" />
      <div className="coach-lines">
        <p className="coach-text">
          {lead && <strong>{lead}</strong>}{" "}
          {gaps.zero.length > 0 &&
            t("muscle.planGapZero", { muscles: gapMuscleText(gaps.zero) })}
        </p>
        <button type="button" className="coach-link" onClick={see}>
          {t("muscle.seeVolume")}
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

type Applied = { id: string; done: string };

/**
 * Plan status' volume card (v6 F3): the same MuscleVolumeCard as Framsteg,
 * with the plan week as the outline, the coach box first and "Veckans
 * karta". A coach action saves the routine, shows "✓ …" in its place and
 * offers Ångra; the groups redraw from the routines.
 */
export function PlanVolumeCard({
  plan,
  today,
  doneToday,
}: {
  plan: Plan;
  today: string;
  doneToday: boolean;
}) {
  useT();
  const { state, save } = useData();
  const { planned, done, trained, musclesOf } = usePlanWeek(plan, today);
  const routines = useMemo(() => routinesById(state.records), [state.records]);
  const suggestions = useMemo(
    () =>
      coachSuggestions({
        rows: muscleVolume(done, planned).rows,
        plan,
        today,
        routines,
        doneToday,
        musclesOf,
      }),
    [done, planned, plan, today, routines, doneToday, musclesOf],
  );
  const [applied, setApplied] = useState<Applied[]>([]);
  const [busy, setBusy] = useState(false);

  const run = async (suggestion: CoachSuggestion) => {
    if (busy) return;
    setBusy(true);
    const old: { id: string; routine: Routine }[] = [];
    try {
      for (const changed of suggestion.apply()) {
        const was = routines.get(changed.id);
        if (was) old.push({ id: changed.id, routine: was });
        await save(changed.id, "routine", changed.routine);
      }
      setApplied((list) => [
        ...list,
        { id: suggestion.id, done: suggestion.done },
      ]);
      notify.success(suggestion.done, {
        undo: {
          run: async () => {
            for (const { id, routine } of old)
              await save(id, "routine", routine);
            setApplied((list) => list.filter((a) => a.id !== suggestion.id));
          },
          failed: t("muscle.gapUndoFailed"),
        },
      });
    } catch {
      notify.error(t("muscle.coachFailed"));
    } finally {
      setBusy(false);
    }
  };

  const open = suggestions.filter((s) => !applied.some((a) => a.id === s.id));
  const coach =
    open.length || applied.length ? (
      <div className="coach-box" role="note">
        <TriangleAlert size={18} aria-hidden="true" />
        <ul className="coach-lines">
          {applied.map((a) => (
            <li key={a.id}>
              <span className="coach-done">
                <Check size={16} aria-hidden="true" />
                {a.done}
              </span>
            </li>
          ))}
          {open.map((s) => (
            <li key={s.id}>
              <strong>{s.text}</strong>
              <br />
              <button
                type="button"
                className="coach-link"
                disabled={busy}
                onClick={() => void run(s)}
              >
                {s.action}
              </button>
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <div id={PLAN_VOLUME_ID} className="plan-volume">
      <MuscleVolumeCard
        done={done}
        plan={planned}
        weekdaysText={weekdaysText(today)}
        coach={coach}
        footnote="plan"
        weekMap
        trained={trained}
        headingId="plan-volume-heading"
      />
    </div>
  );
}
