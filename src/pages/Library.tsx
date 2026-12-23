import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Compass, Dumbbell, FolderPlus, Plus, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import Segmented from "@/components/ui/Segmented";
import BackButton from "@/components/ui/BackButton";
import ListRow from "@/components/ui/ListRow";
import Sheet from "@/components/ui/Sheet";
import RoutinesPanel from "@/components/library/RoutinesPanel";
import { useData } from "@/contexts/useData";
import { routines } from "@/data/selectors";
import { animatePageEntry } from "@/lib/view-transition";
import { reducedMotion } from "@/hooks/useMessages";
import { MOTION } from "@/lib/motion";
import { motionMs } from "@/lib/slow-motion";
import { PROGRAMS_ID } from "@/lib/library-tabs";
import ExercisesPanel, {
  type PanelRequest,
} from "@/components/library/ExercisesPanel";
import DiscoverPanel from "@/components/library/DiscoverPanel";
import PlansTab from "@/components/library/PlansTab";
import {
  LIBRARY_TABS,
  libraryTabOf,
  routinesViewOf,
  type LibraryTab,
} from "@/lib/library-tabs";
import { useT } from "@/i18n/useT";

/**
 * Library, the training setup, in one row of three tabs chosen with `?tab=`
 * (v6 §E1): Rutiner (your routines as tiles, with folders, and the ready
 * programmes under them), Övningar (the catalogue plus your own) and Scheman
 * (the plans, `?tab=plans`). `?view=discover` is Upptäck, a page of its own
 * with the programmes and what people shared. The header's Search acts on the
 * chosen part; + makes an exercise or a plan, and in Rutiner offers a routine,
 * a folder and the way down to the programmes.
 */
export default function Library() {
  const [params, setParams] = useSearchParams();
  const { t } = useT();
  const { state } = useData();
  const tab = libraryTabOf(params.get("tab"));
  const view = routinesViewOf(params.get("view"));
  const discover = tab === "routines" && view === "discover";
  // Upptäck has Library's route, so its slide and scroll are its own: it opens
  // at the top, and Back returns to where Rutiner was.
  const navigate = useNavigate();
  const back = () =>
    window.history.state?.idx > 0 ? navigate(-1) : navigate("/library");
  const page = useRef<HTMLDivElement>(null);
  const shown = useRef(discover);
  const left = useRef(0);
  useLayoutEffect(() => {
    if (shown.current === discover) return;
    shown.current = discover;
    if (discover) left.current = window.scrollY;
    window.scrollTo(0, discover ? 0 : left.current);
    if (page.current) animatePageEntry(page.current, discover ? "push" : "pop");
  }, [discover]);
  const [request, setRequest] = useState<PanelRequest>(null);
  const ask = (kind: "new" | "search" | "folder") =>
    setRequest((r) => ({ kind, n: (r?.n ?? 0) + 1 }));
  // `?new=routine` (Train's first-start row "Bygg en egen rutin") opens a new
  // routine once: Rutiner → Mina, then the panel's own +.
  const [adding, setAdding] = useState(false);
  const hasRoutines = useMemo(
    () => routines(state.records).length > 0,
    [state.records],
  );
  const newRoutine = params.get("new") === "routine";
  useEffect(() => {
    if (!newRoutine) return;
    setParams({}, { replace: true });
    setRequest((r) => ({ kind: "new", n: (r?.n ?? 0) + 1 }));
  }, [newRoutine, setParams]);
  const searchLabel = discover
    ? t("library.searchDiscover")
    : tab === "routines"
      ? t("library.searchRoutines")
      : t("library.searchExercises");
  const newLabel =
    tab === "routines"
      ? t("library.add")
      : tab === "exercises"
        ? t("exercises.new")
        : t("plan.new");
  return (
    <div ref={page} className="page library-page">
      <PageHeader
        title={t(discover ? "library.discover" : "library.title")}
        leading={discover ? <BackButton onClick={back} /> : undefined}
        action={
          <div className="page-header-actions">
            {tab !== "plans" && (
              <button
                type="button"
                className="icon-btn"
                aria-label={searchLabel}
                onClick={() => ask("search")}
              >
                <Search size={22} aria-hidden="true" />
              </button>
            )}
            {!discover && (
              <button
                type="button"
                className="icon-btn filled"
                aria-label={newLabel}
                aria-haspopup={tab === "routines" ? "dialog" : undefined}
                onClick={() =>
                  tab === "routines" ? setAdding(true) : ask("new")
                }
              >
                <Plus size={22} aria-hidden="true" />
              </button>
            )}
          </div>
        }
      />
      {!discover && (
        <Segmented<LibraryTab>
          label={t("library.section")}
          value={tab}
          options={LIBRARY_TABS.map(({ value, label }) => ({
            value,
            label: t(label),
          }))}
          onChange={(next) =>
            setParams(next === "routines" ? {} : { tab: next }, {
              replace: true,
            })
          }
        />
      )}
      {tab === "routines" && !discover && <RoutinesPanel request={request} />}
      {discover && <DiscoverPanel request={request} />}
      {tab === "exercises" && <ExercisesPanel request={request} />}
      {tab === "plans" && <PlansTab request={request} />}
      <Sheet
        open={adding}
        onClose={() => setAdding(false)}
        title={t("library.add")}
      >
        <div className="list">
          <ListRow
            title={t("routines.new")}
            leading={<Dumbbell size={20} aria-hidden="true" />}
            onClick={() => {
              setAdding(false);
              ask("new");
            }}
          />
          {hasRoutines && (
            <ListRow
              title={t("folders.newTitle")}
              leading={<FolderPlus size={20} aria-hidden="true" />}
              onClick={() => {
                setAdding(false);
                ask("folder");
              }}
            />
          )}
          <ListRow
            title={t("library.programs")}
            leading={<Compass size={20} aria-hidden="true" />}
            onClick={() => {
              setAdding(false);
              // Once the sheet has let go of the page's scroll.
              window.setTimeout(
                () =>
                  document.getElementById(PROGRAMS_ID)?.scrollIntoView({
                    behavior: reducedMotion() ? "auto" : "smooth",
                    block: "start",
                  }),
                motionMs(MOTION.sheetOut),
              );
            }}
          />
        </div>
      </Sheet>
    </div>
  );
}
