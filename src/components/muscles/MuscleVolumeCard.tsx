import { useId, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronRight } from "lucide-react";
import Reveal from "@/components/motion/Reveal";
import Sheet from "@/components/ui/Sheet";
import type { Muscle } from "@/data/muscles";
import type { MuscleGroup } from "@/data/muscle-sets";
import type { MuscleSets } from "@/data/muscle-map";
import { muscleVolume, type GroupRow } from "@/data/muscle-volume";
import { toHalfSet } from "@/data/plan-status";
import { categoryLabel, muscleAnatomy } from "@/lib/catalogue-labels";
import { formatDecimal, t } from "@/i18n";
import { useT } from "@/i18n/useT";
import { weekMapTitle } from "@/lib/volume-text";
import WeekHeatMap from "./WeekHeatMap";

/** The guide's top per muscle: a bar is full at 20 sets a muscle. */
const TOP = 20;
const num = (value: number) => formatDecimal(toHalfSet(value));
const pct = (value: number, scale: number) =>
  `${Math.min(100, Math.max(0, (value / scale) * 100)).toFixed(1)}%`;

/** A bar against 20 a muscle: the 10–20 band, the plan as an outline, done filled. */
export function VolumeTrack({
  done,
  plan,
  muscles,
}: {
  done: number;
  plan: number | null;
  muscles: number;
}) {
  const scale = TOP * Math.max(1, muscles);
  return (
    <span className="vol-track" aria-hidden="true">
      <span className="vol-band" />
      {plan ? (
        <span className="vol-plan" style={{ width: pct(plan, scale) }} />
      ) : null}
      <span className="vol-fill" style={{ width: pct(done, scale) }} />
    </span>
  );
}

function MuscleRows({ row, planned }: { row: GroupRow; planned: boolean }) {
  const hasMinor = row.muscles.some((m) => m.minor);
  return (
    <div className="vol-sub">
      <ul className="vol-muscles">
        {row.muscles.map((m) => (
          <li
            key={m.muscle}
            className={"vol-muscle" + (m.minor ? " is-minor" : "")}
            aria-label={
              t("muscle.muscleLabel", {
                muscle: muscleAnatomy(m.muscle),
                sets: num(m.done),
              }) +
              (planned
                ? ", " + t("muscle.planValue", { plan: num(m.plan) })
                : "")
            }
          >
            <span className="vol-name" aria-hidden="true">
              {muscleAnatomy(m.muscle)}
            </span>
            <VolumeTrack
              done={m.done}
              plan={planned ? m.plan : null}
              muscles={1}
            />
            <span className="vol-value" aria-hidden="true">
              {num(m.done)}
              {planned && (
                <small>{t("muscle.planValue", { plan: num(m.plan) })}</small>
              )}
            </span>
          </li>
        ))}
      </ul>
      {hasMinor && (
        <p className="vol-note">
          {t(row.judged ? "muscle.minorNote" : "muscle.coreNote")}
        </p>
      )}
    </div>
  );
}

/** One group: a 44px row that folds out a 28px row per muscle. */
function GroupRowView({
  row,
  planned,
  open,
  onToggle,
}: {
  row: GroupRow;
  planned: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  const group = categoryLabel(row.group);
  const label = row.judged
    ? (() => {
        const base = t("muscle.groupLabel", {
          group,
          sets: num(row.sum),
          inside: row.inside,
          mains: row.mains,
        });
        return planned
          ? t("muscle.groupPlanLabel", { label: base, plan: num(row.planSum) })
          : base;
      })()
    : t("muscle.coreLabel", { group });
  return (
    <li className="vol-group" data-group={row.group}>
      <button
        type="button"
        className="vol-row"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={onToggle}
      >
        <span className="vol-name">
          <ChevronRight className="vol-chev" size={16} aria-hidden="true" />
          {group}
        </span>
        {row.judged ? (
          <VolumeTrack
            done={row.sum}
            plan={planned ? row.planSum : null}
            muscles={row.mains}
          />
        ) : (
          <span className="vol-muted">{t("muscle.notJudged")}</span>
        )}
        <span className="vol-value">
          {row.judged ? (
            <>
              <span className="vol-sum">
                {row.allInside && (
                  <Check className="vol-ok" size={14} aria-hidden="true" />
                )}
                {num(row.sum)}
              </span>
              <small>
                {row.mains > 1
                  ? t("muscle.insideOf", {
                      inside: row.inside,
                      mains: row.mains,
                    })
                  : t(row.allInside ? "muscle.inside" : "muscle.of10")}
              </small>
            </>
          ) : (
            "–"
          )}
        </span>
      </button>
      <div id={id}>
        <Reveal>{open && <MuscleRows row={row} planned={planned} />}</Reveal>
      </div>
    </li>
  );
}

/**
 * Sets per muscle this week (v6 D1, F3; §D11), on Framsteg and on plan
 * status: one row per group with the main muscles' sets summed against 10–20
 * a muscle, folding out a row per muscle the map draws, by its anatomical
 * name. `plan` adds the planned week as an outline; `coach` goes first (F3);
 * `weekMap` adds "Veckans karta", which opens the map in a sheet.
 */
export default function MuscleVolumeCard({
  done,
  plan,
  weekdaysText: days,
  coach,
  footnote = "progress",
  weekMap = false,
  trained,
  defaultOpen = [],
  headingId = "volume-heading",
}: {
  done: MuscleSets;
  plan?: MuscleSets | null;
  /** "mån–tor": the week's days so far. */
  weekdaysText: string;
  coach?: ReactNode;
  footnote?: "progress" | "plan";
  weekMap?: boolean;
  /** Muscles trained without hard sets (a sport, P6): on the map, never in the numbers. */
  trained?: ReadonlySet<Muscle>;
  /** Groups shown open at first (tests, deep links). */
  defaultOpen?: readonly (MuscleGroup | "collapsed")[];
  headingId?: string;
}) {
  useT();
  const planned = !!plan;
  const { rows, collapsed } = useMemo(
    () => muscleVolume(done, plan ?? {}),
    [done, plan],
  );
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () => new Set(defaultOpen),
  );
  const toggle = (key: string) =>
    setOpen((now) => {
      const next = new Set(now);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const [mapOpen, setMapOpen] = useState(false);
  // One collapsed group reads as itself; two or more fold into one row (R5-1).
  const folded = collapsed.length > 1 ? new Set(collapsed) : new Set();
  const view = (row: GroupRow) => (
    <GroupRowView
      key={row.group}
      row={row}
      planned={planned}
      open={open.has(row.group)}
      onToggle={() => toggle(row.group)}
    />
  );
  const foldedRows = rows.filter((r) => folded.has(r.group));
  const zeroId = useId();
  // v6 §D13: a sport in the week shows on the map, never in the numbers.
  const sportNote = trained?.size ? (
    <p className="vol-foot vol-sport-note">{t("sport.mapNote")}</p>
  ) : null;
  return (
    <section className="card vol-card" aria-labelledby={headingId}>
      <div className="vol-head">
        <h2 id={headingId}>{t("muscle.cardTitle")}</h2>
        <p className="vol-subline">{t("muscle.cardSub", { days })}</p>
      </div>
      {coach}
      <ul className="vol-legend" aria-hidden="true">
        <li>
          <i className="vol-key-done" />
          {t("muscle.legendDone")}
        </li>
        {planned && (
          <li>
            <i className="vol-key-plan" />
            {t("muscle.legendPlan")}
          </li>
        )}
        <li>
          <i className="vol-key-band" />
          {t("muscle.legendBand")}
        </li>
      </ul>
      <ul className="vol-groups">
        {rows.filter((r) => r.judged && !folded.has(r.group)).map(view)}
        {foldedRows.length > 0 && (
          <li className="vol-group is-zero">
            <button
              type="button"
              className="vol-row"
              aria-expanded={open.has("collapsed")}
              aria-controls={zeroId}
              onClick={() => toggle("collapsed")}
            >
              <span className="vol-name">
                <ChevronRight
                  className="vol-chev"
                  size={16}
                  aria-hidden="true"
                />
                <span className="vol-zero-name">
                  {t("muscle.collapsedGroups", { count: foldedRows.length })}
                  <small>
                    {foldedRows
                      .map((r) => categoryLabel(r.group).toLocaleLowerCase())
                      .join(", ")}
                  </small>
                </span>
              </span>
              <span className="vol-muted">{t("muscle.collapsedText")}</span>
              <span className="vol-value">
                <span className="vol-sum">0</span>
                <small>{t("muscle.of10")}</small>
              </span>
            </button>
            <div id={zeroId}>
              <Reveal>
                {open.has("collapsed") && (
                  <ul className="vol-groups is-nested">
                    {foldedRows.map(view)}
                  </ul>
                )}
              </Reveal>
            </div>
          </li>
        )}
        {rows.filter((r) => !r.judged).map(view)}
      </ul>
      <p className="vol-foot">
        {t(footnote === "plan" ? "muscle.footPlan" : "muscle.footProgress")}
      </p>
      {weekMap && (
        <>
          <button
            type="button"
            className="vol-map-row"
            aria-label={t("muscle.weekMapOpen")}
            aria-haspopup="dialog"
            onClick={() => setMapOpen(true)}
          >
            <WeekHeatMap sets={done} trained={trained} compact />
            <span className="vol-map-text">
              <strong>{t("muscle.weekMap")}</strong>
              <span>{t("muscle.weekMapSub", { days })}</span>
              <span className="vol-map-link">{t("muscle.showLarge")}</span>
            </span>
          </button>
          {sportNote}
          <Sheet
            open={mapOpen}
            onClose={() => setMapOpen(false)}
            title={t("muscle.weekMap")}
            description={t("muscle.mapSheetSub", { days })}
          >
            <WeekHeatMap
              sets={done}
              trained={trained}
              title={weekMapTitle(done)}
            />
            {sportNote}
          </Sheet>
        </>
      )}
    </section>
  );
}
