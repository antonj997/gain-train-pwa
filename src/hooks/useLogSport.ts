// v6 §S: "Logga sport" — the quick flow that saves a finished workout holding
// one sport, from Train and from a planned day ("Gjorde en sport i stället").
// `saveSport` is the save itself, kept apart so it is tested
// (tests/log-sport.test.ts).
import { useCallback, useMemo, useState } from "react";
import { useData } from "@/contexts/useData";
import { today, type RecordDoc, type Workout } from "@/data/model";
import { activePlans } from "@/data/plans";
import { planStartFor } from "@/data/phase";
import { equipmentLookup } from "@/data/progression";
import { sportWorkout, type SportEntry, type SportValues } from "@/data/sport";
import { exerciseDisplayName } from "@/lib/exercise-name";
import { notify as defaultNotify } from "@/lib/message-store";
import { t } from "@/i18n";

export type SaveSportInput = {
  sport: Pick<SportEntry, "id" | "name">;
  date: string;
  values: SportValues;
  note?: string;
};

export type SaveSportDeps = {
  records: Record<string, RecordDoc>;
  save: (id: string, kind: "workout", payload: Workout) => Promise<void>;
  deleteRecord: (id: string) => Promise<void>;
  notify?: Pick<typeof defaultNotify, "success">;
  now?: number;
};

/**
 * Saves the sport as a finished workout on the date (§S "Saving"): named for
 * the sport as shown, inside a running plan with its mark like a planned
 * start. Train then says "{sport} sparad i Kalender" with Ångra, which deletes
 * the record. Resolves with the new workout's id.
 */
export async function saveSport(
  { records, save, deleteRecord, notify = defaultNotify, now }: SaveSportDeps,
  { sport, date, values, note }: SaveSportInput,
): Promise<string> {
  const name = exerciseDisplayName(sport.id, sport.name);
  const plan = activePlans(records).find(
    (p) => !p.paused && p.startDate <= date && date <= p.endDate,
  );
  const planMark = plan
    ? planStartFor(plan, date, equipmentLookup(records))?.mark
    : undefined;
  const payload = sportWorkout({
    exerciseId: sport.id,
    name,
    date,
    values,
    note,
    planMark,
    now,
  });
  const id = crypto.randomUUID();
  await save(id, "workout", payload);
  notify.success(t("sport.saved", { sport: name }), {
    undo: { run: () => deleteRecord(id), failed: t("sport.undoFailed") },
  });
  return id;
}

/** What the "Logga pass" sheet shows: a workout's choices or a sport. */
export type LogMode = "workout" | "sport";

/**
 * The "Logga pass" sheet's state: open it on a date, on a workout or a sport,
 * and save a sport from it.
 */
export function useLogSport() {
  const { state, save, deleteRecord } = useData();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [mode, setMode] = useState<LogMode>("sport");
  // Bumped on every open, so the sheet starts again from the list.
  const [session, setSession] = useState(0);
  const show = useCallback((on?: string, as: LogMode = "sport") => {
    setDate(on ?? today());
    setMode(as);
    setSession((n) => n + 1);
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  const submit = useCallback(
    async (input: SaveSportInput) => {
      await saveSport(
        {
          records: state.records,
          save: (id, kind, payload) => save(id, kind, payload),
          deleteRecord,
        },
        input,
      );
      setOpen(false);
    },
    [state.records, save, deleteRecord],
  );
  return useMemo(
    () => ({ open, date, mode, setMode, session, show, close, submit }),
    [open, date, mode, session, show, close, submit],
  );
}

export type LogSport = ReturnType<typeof useLogSport>;
