import Segmented from "@/components/ui/Segmented";
import type { KeyStats as Stats, KeyStatsWeeks } from "@/data/key-stats";
import { t } from "@/i18n";
import { useT } from "@/i18n/useT";

/** A change with its arrow: ↑ in the accent, ↓ muted, nothing when equal. */
function Change({ delta }: { delta: number }) {
  if (!delta) return null;
  const up = delta > 0;
  return (
    <span
      className={"key-change" + (up ? " is-up" : "")}
      aria-label={t(up ? "progress.keyUp" : "progress.keyDown", {
        n: Math.abs(delta),
      })}
    >
      <span aria-hidden="true">
        {up ? "↑" : "↓"} {Math.abs(delta)}
      </span>
    </span>
  );
}

/**
 * Framsteg's "Nyckeltal" (v6 D1): the period as a segment inside the card
 * (R-Hier 1), then workouts, sets and records against as many weeks before.
 */
export default function KeyStats({
  stats,
  weeks,
  onWeeks,
}: {
  stats: Stats;
  weeks: KeyStatsWeeks;
  onWeeks: (weeks: KeyStatsWeeks) => void;
}) {
  useT();
  return (
    <section className="card key-stats" aria-labelledby="key-stats-heading">
      <h2 id="key-stats-heading">{t("progress.keyStats")}</h2>
      <Segmented<"4" | "12">
        label={t("progress.period")}
        value={String(weeks) as "4" | "12"}
        options={[
          { value: "4", label: t("progress.k4w") },
          { value: "12", label: t("progress.k12w") },
        ]}
        onChange={(value) => onWeeks(Number(value) as KeyStatsWeeks)}
      />
      <p className="key-against">
        {t("progress.keyAgainst", { count: weeks })}
      </p>
      <dl className="key-grid">
        <div>
          <dt>
            {t("progress.keyWorkouts")} <Change delta={stats.workoutsDelta} />
          </dt>
          <dd>{stats.workouts}</dd>
        </div>
        <div>
          <dt>
            {t("progress.keySets")} <Change delta={stats.setsDelta} />
          </dt>
          <dd>{stats.sets}</dd>
        </div>
        <div>
          <dt>{t("progress.keyRecords")}</dt>
          <dd>{stats.records}</dd>
        </div>
      </dl>
    </section>
  );
}
