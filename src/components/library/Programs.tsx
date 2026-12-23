import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useData } from "@/contexts/useData";
import ProgramList from "@/components/library/ProgramList";
import ProgramSheet from "@/components/library/ProgramSheet";
import { musclesLookup } from "@/data/exercise-muscles";
import { PROGRAMS, programById, type Program } from "@/data/programs";
import { routines } from "@/data/selectors";
import {
  isProgramAdded,
  programRoutines,
  routinesToRemove,
} from "@/lib/program-actions";
import type { ProgramChip } from "@/lib/program-view";
import { notify } from "@/lib/message-store";
import { newPlanPath } from "@/lib/routes";
import { useT } from "@/i18n/useT";

/**
 * The standard programmes with their + and their sheet: under your own
 * routines in Library → Rutiner (without the kind chips), and first on
 * Upptäck. They work without an account.
 */
export default function Programs({
  chips = true,
  title,
}: {
  chips?: boolean;
  /** Another heading than "Färdiga program från Gain Train". */
  title?: string;
}) {
  const { state, save, deleteRecord } = useData();
  const { t } = useT();
  const navigate = useNavigate();
  const own = useMemo(() => routines(state.records), [state.records]);
  // The standard programmes: "+" writes their routines, ✓ takes them back.
  const [chip, setChip] = useState<ProgramChip>("all");
  const [programId, setProgramId] = useState<string | null>(null);
  const [programBusy, setProgramBusy] = useState(false);
  const musclesOf = useMemo(
    () => musclesLookup(state.records),
    [state.records],
  );
  /** Adds the programme's routines that are not in its folder yet; how many. */
  const addProgram = async (p: Program) => {
    const present = new Set(
      own
        .filter((r) => r.payload.folder === p.title)
        .map((r) => r.payload.name),
    );
    const missing = programRoutines(p).filter((r) => !present.has(r.name));
    for (const routine of missing)
      await save(crypto.randomUUID(), "routine", routine);
    return missing.length;
  };
  const toggleProgram = async (p: Program) => {
    if (programBusy) return;
    setProgramBusy(true);
    try {
      if (isProgramAdded(p, own)) {
        const ids = routinesToRemove(p, own);
        for (const id of ids) await deleteRecord(id);
        const kept = own.filter(
          (r) =>
            r.payload.folder === p.title &&
            p.routines.some((x) => x.name === r.payload.name) &&
            !ids.includes(r.id),
        ).length;
        notify.success(
          t("discover.programRemoved", { title: p.title }) +
            (kept ? " " + t("discover.programKept", { count: kept }) : ""),
        );
      } else {
        const count = await addProgram(p);
        notify.success(t("discover.programAdded", { count, title: p.title }));
      }
    } catch {
      notify.error(t("discover.programFailed", { title: p.title }));
    } finally {
      setProgramBusy(false);
    }
  };
  // "Gör det till ett schema": the routines first, then Nytt schema with its weeks.
  const programPlan = async (p: Program) => {
    if (programBusy) return;
    setProgramBusy(true);
    try {
      await addProgram(p);
      setProgramId(null);
      navigate(newPlanPath(p.id));
    } catch {
      notify.error(t("discover.programFailed", { title: p.title }));
    } finally {
      setProgramBusy(false);
    }
  };
  const openProgram = programById(programId) ?? null;
  return (
    <>
      <ProgramList
        programs={PROGRAMS}
        chip={chip}
        onChip={chips ? setChip : undefined}
        title={title}
        isAdded={(p) => isProgramAdded(p, own)}
        busy={programBusy}
        onToggle={(p) => void toggleProgram(p)}
        onOpen={(p) => setProgramId(p.id)}
      />
      <ProgramSheet
        program={openProgram}
        musclesOf={musclesOf}
        added={!!openProgram && isProgramAdded(openProgram, own)}
        busy={programBusy}
        onClose={() => setProgramId(null)}
        onToggle={(p) => void toggleProgram(p)}
        onMakePlan={(p) => void programPlan(p)}
      />
    </>
  );
}
