import { useId, useMemo, useState, type ReactNode } from "react";
import {
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  Play,
  Plus,
  Search,
} from "lucide-react";
import Sheet from "@/components/ui/Sheet";
import Segmented from "@/components/ui/Segmented";
import ListRow from "@/components/ui/ListRow";
import Reveal from "@/components/motion/Reveal";
import ExerciseAvatar from "@/components/items/ExerciseAvatar";
import SetNumberInput from "@/components/SetNumberInput";
import { useData } from "@/contexts/useData";
import { useCardioFields } from "@/hooks/useCardioFields";
import type { LogMode, LogSport } from "@/hooks/useLogSport";
import { musclesLookup } from "@/data/exercise-muscles";
import { today } from "@/data/model";
import {
  recentSports,
  sportEntries,
  sportFieldsLine,
  sportTrainsLine,
  type SportEntry,
  type SportValues,
} from "@/data/sport";
import type { ExerciseMuscles } from "@/data/muscles";
import {
  formatDistance,
  formatDuration,
  formatPace,
  paceUnit,
  parseDistance,
  parseDuration,
  type CardioFields,
  type CardioMetric,
} from "@/lib/cardio";
import { errorMessage } from "@/lib/errors";
import { exerciseDisplayName } from "@/lib/exercise-name";
import { searchExercises } from "@/lib/exercise-search";
import { notify } from "@/lib/message-store";
import { t } from "@/i18n";
import {
  canSaveSport,
  sportDateLabel,
  type SportDraft as Draft,
  type SportInput,
} from "@/lib/sport-form";
import { useT } from "@/i18n/useT";
import ExerciseEditorSheet, {
  type ExerciseDraft,
} from "@/components/library/ExerciseEditorSheet";
import { newSportPayload, sportCardioFields } from "@/lib/sport";

/** The fields a sport logs, in their order: time first (§D13). */
const SPORT_INPUTS: readonly SportInput[] = [
  "time",
  "distance",
  "calories",
  "heartRate",
];
const KEY: Record<SportInput, keyof SportValues> = {
  time: "durationSec",
  distance: "distanceM",
  calories: "calories",
  heartRate: "heartRate",
};

/** The date chip and, under it, the past-workout date field it opens. */
export function DateChip({
  date,
  onDate,
}: {
  date: string;
  onDate: (date: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const id = useId();
  const label = sportDateLabel(date);
  return (
    <div className="sport-date">
      <button
        type="button"
        className="filter-chip sport-date-chip"
        aria-expanded={editing}
        aria-controls={id}
        aria-label={t("sport.changeDate", { date: label })}
        onClick={() => setEditing((on) => !on)}
      >
        <CalendarDays size={18} aria-hidden="true" />
        {label}
      </button>
      <div id={id}>
        <Reveal>
          {editing && (
            <label className="sheet-field sport-date-field">
              <span className="sheet-label">{t("sport.date")}</span>
              <input
                type="date"
                value={date}
                max={today()}
                onChange={(e) => {
                  if (e.target.value) onDate(e.target.value);
                }}
              />
            </label>
          )}
        </Reveal>
      </div>
    </div>
  );
}

/**
 * Step 1 (§S): "Sök sport", "Senast" (up to five, latest first), "Alla
 * sporter" A–Ö and "Ny sport". A row is the sport's avatar, its name and its
 * fields ("Tid · distans").
 */
export function SportChooser({
  entries,
  recent,
  fieldsOf,
  onPick,
  onNew,
  dateChip,
}: {
  entries: readonly SportEntry[];
  /** Recently logged sports' ids, latest first. */
  recent: readonly string[];
  fieldsOf: (entry: SportEntry) => CardioFields;
  onPick: (entry: SportEntry) => void;
  onNew?: () => void;
  dateChip?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const matches = useMemo(
    () => searchExercises(entries, query),
    [entries, query],
  );
  const recentEntries = query.trim()
    ? []
    : recent
        .map((id) => entries.find((e) => e.id === id))
        .filter((e): e is SportEntry => !!e);
  const row = (entry: SportEntry, group: string) => {
    const name = exerciseDisplayName(entry.id, entry.name);
    return (
      <ListRow
        key={group + entry.id}
        className="sport-row"
        leading={<ExerciseAvatar exerciseId={entry.id} category="Sport" />}
        title={name}
        sub={sportFieldsLine(fieldsOf(entry).fields)}
        chevron
        onClick={() => onPick(entry)}
      />
    );
  };
  return (
    <div className="sport-chooser">
      {dateChip}
      <label className="search-field sport-search">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder={t("sport.search")}
          aria-label={t("sport.search")}
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {recentEntries.length > 0 && (
        <section aria-label={t("sport.recent")}>
          <h3 className="group-title">{t("sport.recent")}</h3>
          <div className="list">{recentEntries.map((e) => row(e, "r"))}</div>
        </section>
      )}
      <section aria-label={t("sport.all")}>
        <h3 className="group-title">{t("sport.all")}</h3>
        <div className="list">
          {matches.map((e) => row(e, "a"))}
          {!matches.length && (
            <p className="row-sub sport-empty">{t("sport.noMatch")}</p>
          )}
          {onNew && (
            <ListRow
              className="sport-row"
              tone="accent"
              leading={
                <span className="sport-new-icon" aria-hidden="true">
                  <Plus size={22} />
                </span>
              }
              title={t("sport.new")}
              onClick={onNew}
            />
          )}
        </div>
      </section>
    </div>
  );
}

/**
 * Step 2 (§S): the sport's avatar and name, its fields as the cardio set's
 * inputs ("Tid" required), "Tränar …" with its note, "Anteckning (valfritt)"
 * and "Spara", disabled until there is a time ("Fyll i tiden").
 */
export function SportLogForm({
  sport,
  fields,
  muscles,
  values,
  onValues,
  note,
  onNote,
  busy = false,
  onSave,
  onBack,
  dateChip,
}: {
  sport: SportEntry;
  fields: CardioFields;
  muscles: ExerciseMuscles;
  values: Draft;
  onValues: (values: Draft) => void;
  note: string;
  onNote: (note: string) => void;
  busy?: boolean;
  onSave: () => void;
  /** Back to the list; none when editing a logged sport. */
  onBack?: () => void;
  dateChip?: ReactNode;
}) {
  const name = exerciseDisplayName(sport.id, sport.name);
  const unit = fields.distanceUnit;
  const shown = SPORT_INPUTS.filter(
    (m) => m === "time" || fields.fields.includes(m as CardioMetric),
  );
  const hintId = useId();
  const ready = canSaveSport(values);
  const trains = sportTrainsLine(muscles);
  const pace = shown.includes("distance")
    ? formatPace(values.durationSec, values.distanceM, unit)
    : "";
  const label = (metric: SportInput) =>
    metric === "time"
      ? t("cardio.metricTime")
      : metric === "distance"
        ? t("sport.fieldDistance", { unit })
        : metric === "calories"
          ? t("cardio.metricCalories")
          : t("cardio.metricHeartRate");
  const input = (metric: SportInput) => {
    const key = KEY[metric];
    const common = {
      value: (values[key] as number | null | undefined) ?? null,
      inputText: values.texts?.[metric],
      onValueChange: (value: number | null, text?: string) =>
        onValues({
          ...values,
          [key]: value,
          texts: { ...values.texts, [metric]: text },
        }),
    };
    if (metric === "time")
      return (
        <SetNumberInput
          {...common}
          entry="timer"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder={t("set.phTime")}
          parse={parseDuration}
          format={formatDuration}
          aria-describedby={ready ? undefined : hintId}
          aria-required="true"
        />
      );
    if (metric === "distance")
      return (
        <SetNumberInput
          {...common}
          inputMode={unit === "m" ? "numeric" : "decimal"}
          pattern={unit === "m" ? "[0-9]*" : undefined}
          placeholder={unit}
          parse={(text) => parseDistance(text, unit)}
          format={(value) => formatDistance(value, unit)}
        />
      );
    return (
      <SetNumberInput
        {...common}
        inputMode="numeric"
        pattern="[0-9]*"
        placeholder={metric === "calories" ? "kcal" : "bpm"}
      />
    );
  };
  return (
    <div className="sport-log">
      {dateChip}
      <div className="sport-head">
        {onBack && (
          <button
            type="button"
            className="icon-btn"
            aria-label={t("common.back")}
            onClick={onBack}
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
        )}
        <ExerciseAvatar exerciseId={sport.id} category="Sport" />
        <strong className="sport-name">{name}</strong>
      </div>
      <div className="sport-fields">
        {shown.map((metric) => (
          <label key={metric} className="sheet-field sport-field">
            <span className="sheet-label">{label(metric)}</span>
            {input(metric)}
          </label>
        ))}
      </div>
      {pace && (
        <p className="row-sub sport-pace">
          {`${t("cardio.metricPace")} ${pace} ${paceUnit(unit)}`}
        </p>
      )}
      {trains && (
        <p className="sport-trains">
          <span>{trains}</span>
          <span className="row-sub">{t("sport.trainsNote")}</span>
        </p>
      )}
      <label className="sheet-field">
        <span className="sheet-label">{t("editor.noteOptional")}</span>
        <textarea
          value={note}
          maxLength={1000}
          rows={2}
          onChange={(e) => onNote(e.target.value)}
        />
      </label>
      <div className="sheet-footer">
        <button
          type="button"
          className="btn-primary btn-block"
          disabled={!ready || busy}
          aria-describedby={ready ? undefined : hintId}
          onClick={onSave}
        >
          {busy ? t("common.saving") : t("common.save")}
        </button>
        {!ready && (
          <p id={hintId} className="row-sub sport-hint">
            {t("sport.timeRequired")}
          </p>
        )}
      </div>
    </div>
  );
}

/** How "Logga pass" starts a workout: today with its clock, or an earlier one. */
export type LogWorkout = {
  /** A workout is already done today: "Ett till pass i dag". */
  another: boolean;
  onToday: () => void;
  onEarlier: () => void;
};

/** "Logga pass" on a workout: today (the clock starts) or an earlier one. */
function WorkoutChoices({ another, onToday, onEarlier }: LogWorkout) {
  return (
    <div className="sheet-menu log-choice">
      <button type="button" className="sheet-menu-item" onClick={onToday}>
        <Play size={20} aria-hidden="true" />
        <span className="log-choice-text">
          {t(another ? "logChoice.today" : "logChoice.todayFirst")}
          <span className="row-sub">{t("logChoice.todayHint")}</span>
        </span>
      </button>
      <button type="button" className="sheet-menu-item" onClick={onEarlier}>
        <CalendarClock size={20} aria-hidden="true" />
        <span className="log-choice-text">
          {t("logChoice.earlier")}
          <span className="row-sub">{t("logChoice.earlierHint")}</span>
        </span>
      </button>
    </div>
  );
}

/**
 * "Logga pass" (§S): with `workout`, a switch between a workout (today or an
 * earlier one) and a sport; without it, the sport alone ("Gjorde en sport i
 * stället" on a planned day). A sport is chosen, its time and fields filled
 * in, and saved; it never starts a live workout.
 */
export default function LogSportSheet({
  controller,
  workout,
}: {
  controller: LogSport;
  workout?: LogWorkout;
}) {
  useT();
  const { state, save: saveRecord } = useData();
  const { fieldsFor, setFields } = useCardioFields();
  const {
    open,
    date: initialDate,
    mode,
    setMode,
    session,
    close,
    submit,
  } = controller;
  const onWorkout = !!workout && mode === "workout";
  const entries = useMemo(() => sportEntries(state.records), [state.records]);
  const recent = useMemo(() => recentSports(state.records), [state.records]);
  const musclesOf = useMemo(
    () => musclesLookup(state.records),
    [state.records],
  );
  const fieldsOf = (entry: SportEntry) => fieldsFor(entry.id, "Sport");
  // A fresh form on every open.
  const [form, setForm] = useState<{
    session: number;
    date: string;
    sport: SportEntry | null;
    values: Draft;
    note: string;
  }>({ session, date: initialDate, sport: null, values: {}, note: "" });
  if (form.session !== session)
    setForm({ session, date: initialDate, sport: null, values: {}, note: "" });
  const [busy, setBusy] = useState(false);
  // "Ny sport": the editor in sport mode over the sheet (§S). Once saved,
  // the new sport opens in step 2.
  const [newSport, setNewSport] = useState<ExerciseDraft | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorError, setEditorError] = useState("");
  const startNewSport = () => {
    if (!newSport) {
      const { payload, cardioFields } = newSportPayload({
        name: "",
        fields: [],
        muscles: {},
        icon: "sport",
      });
      setNewSport({
        id: crypto.randomUUID(),
        data: payload,
        fields: cardioFields,
      });
    }
    setEditorError("");
    setEditorOpen(true);
  };
  const saveNewSport = async () => {
    if (!newSport || busy) return;
    setBusy(true);
    setEditorError("");
    try {
      const fields = newSport.fields ?? sportCardioFields([]);
      await saveRecord(newSport.id, "exercise", newSport.data);
      await setFields(newSport.id, fields);
      const entry: SportEntry = {
        id: newSport.id,
        name: newSport.data.name.trim(),
        category: "Sport",
        custom: true,
      };
      setNewSport(null);
      setEditorOpen(false);
      setForm((f) => ({ ...f, sport: entry, values: {}, note: "" }));
    } catch (error) {
      setEditorError(errorMessage(error, t("exercises.saveFailed")));
    } finally {
      setBusy(false);
    }
  };
  const chip = (
    <DateChip
      date={form.date}
      onDate={(date) => setForm((f) => ({ ...f, date }))}
    />
  );
  const save = async () => {
    if (!form.sport || busy || !canSaveSport(form.values)) return;
    setBusy(true);
    try {
      const { texts: _texts, ...values } = form.values;
      await submit({
        sport: form.sport,
        date: form.date,
        values,
        note: form.note,
      });
    } catch (error) {
      notify.error(errorMessage(error, t("sport.saveFailed")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!busy) close();
      }}
      title={t(workout ? "logChoice.title" : "sport.log")}
      size="full"
      className="sport-sheet"
    >
      {/* The switch shows until a sport is picked; its form has a back arrow. */}
      {workout && !(mode === "sport" && form.sport) && (
        <div className="log-mode">
          <Segmented<LogMode>
            label={t("logChoice.title")}
            value={mode}
            options={[
              { value: "workout", label: t("logChoice.workout") },
              { value: "sport", label: t("logChoice.sport") },
            ]}
            onChange={setMode}
          />
        </div>
      )}
      {onWorkout && workout ? (
        <WorkoutChoices {...workout} />
      ) : form.sport ? (
        <SportLogForm
          sport={form.sport}
          fields={fieldsOf(form.sport)}
          muscles={musclesOf(form.sport.id)}
          values={form.values}
          onValues={(values) => setForm((f) => ({ ...f, values }))}
          note={form.note}
          onNote={(note) => setForm((f) => ({ ...f, note }))}
          busy={busy}
          onSave={() => void save()}
          onBack={() =>
            setForm((f) => ({ ...f, sport: null, values: {}, note: "" }))
          }
          dateChip={chip}
        />
      ) : (
        <SportChooser
          entries={entries}
          recent={recent}
          fieldsOf={fieldsOf}
          onPick={(sport) => setForm((f) => ({ ...f, sport }))}
          onNew={startNewSport}
          dateChip={chip}
        />
      )}
      <ExerciseEditorSheet
        mode="sport"
        open={open && editorOpen}
        draft={newSport}
        retained
        saved={false}
        busy={busy}
        error={editorError}
        exercises={entries}
        onChange={setNewSport}
        onSave={() => void saveNewSport()}
        onDelete={() => {}}
        onClose={() => setEditorOpen(false)}
        onDiscard={() => {
          setNewSport(null);
          setEditorOpen(false);
        }}
      />
    </Sheet>
  );
}
