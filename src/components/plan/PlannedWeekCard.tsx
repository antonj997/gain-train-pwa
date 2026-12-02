import { useMemo, useState } from "react";
import { Check, TriangleAlert } from "lucide-react";
import WeekHeatMap from "@/components/muscles/WeekHeatMap";
import { useData } from "@/contexts/useData";
import type { Plan, Routine } from "@/data/model";
import { musclesLookup } from "@/data/exercise-muscles";
import { planWeekVolume, routinesById } from "@/data/muscle-volume";
import {
  gapActions,
  gapMuscleText,
  planGaps,
  type GapAction,
} from "@/data/plan-gaps";
import { notify } from "@/lib/message-store";
import { t } from "@/i18n";
import { useT } from "@/i18n/useT";
import { gapLead } from "@/lib/volume-text";

type Applied = { id: GapAction["id"]; done: string };

/**
 * The new plan's "Planerad vecka" (v6 F1, §D11): hard sets per muscle from
 * the routines' working sets on the map, and a warning when the week has no
 * pulling or no hip hinge, with one or two actions. An action changes the
 * routine record (saved at once) or the draft's week, shows "✓ …" in its
 * place and offers Ångra in a message.
 */
export default function PlannedWeekCard({
  plan,
  onPlan,
}: {
  plan: Plan;
  /** Changes the draft plan (the pull day goes into its week). */
  onPlan: (next: Plan) => void;
}) {
  useT();
  const { state, save } = useData();
  const musclesOf = useMemo(
    () => musclesLookup(state.records),
    [state.records],
  );
  const planned = useMemo(
    () => planWeekVolume(plan, state.records, 1, musclesOf),
    [plan, state.records, musclesOf],
  );
  const gaps = planGaps(planned);
  const routines = useMemo(() => routinesById(state.records), [state.records]);
  const actions = gaps ? gapActions(plan, routines, gaps, musclesOf) : [];
  const [applied, setApplied] = useState<Applied[]>([]);
  const [busy, setBusy] = useState(false);
  if (!Object.keys(planned).length) return null;

  const run = async (action: GapAction) => {
    if (busy) return;
    setBusy(true);
    const before = plan;
    const old: { id: string; routine: Routine }[] = [];
    try {
      const result = action.apply();
      for (const changed of result.routines) {
        const was = routines.get(changed.id);
        if (was) old.push({ id: changed.id, routine: was });
        await save(changed.id, "routine", changed.routine);
      }
      if (result.plan !== plan) onPlan(result.plan);
      setApplied((list) => [...list, { id: action.id, done: action.done }]);
      notify.success(action.done, {
        undo: {
          run: async () => {
            for (const { id, routine } of old)
              await save(id, "routine", routine);
            if (result.plan !== plan) onPlan(before);
            setApplied((list) => list.filter((a) => a.id !== action.id));
          },
          failed: t("muscle.gapUndoFailed"),
        },
      });
    } catch {
      notify.error(t("muscle.gapFailed"));
    } finally {
      setBusy(false);
    }
  };

  const open = actions.filter((a) => !applied.some((d) => d.id === a.id));
  const showBox =
    (gaps && (gaps.pull || gaps.hinge || gaps.zero.length)) || applied.length;
  return (
    <div className="card planned-week" aria-labelledby="planned-week-heading">
      <div className="vol-head">
        <h3 id="planned-week-heading">{t("muscle.plannedWeek")}</h3>
        <p className="vol-subline">{t("muscle.plannedWeekSub")}</p>
      </div>
      {showBox ? (
        <div className="coach-box" role="note">
          <TriangleAlert size={18} aria-hidden="true" />
          <div className="coach-lines">
            {gaps && (
              <p className="coach-text">
                {gapLead(gaps, "editor") && (
                  <strong>{gapLead(gaps, "editor")}</strong>
                )}{" "}
                {gaps.zero.length > 0 &&
                  t("muscle.gapZero", {
                    muscles: gapMuscleText(gaps.zero),
                  })}{" "}
                {gaps.gluteNoHams && t("muscle.gapGlute")}
              </p>
            )}
            {applied.map((a) => (
              <span key={a.id} className="coach-done">
                <Check size={16} aria-hidden="true" />
                {a.done}
              </span>
            ))}
            {open.map((action) => (
              <button
                key={action.id}
                type="button"
                className="coach-link"
                disabled={busy}
                onClick={() => void run(action)}
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <WeekHeatMap sets={planned} className="is-planned" />
    </div>
  );
}
