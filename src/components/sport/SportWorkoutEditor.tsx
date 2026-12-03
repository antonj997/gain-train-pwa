import { useMemo, useState } from "react";
import PageHeader from "@/components/PageHeader";
import BackButton from "@/components/ui/BackButton";
import { DateChip, SportLogForm } from "@/components/sport/LogSportSheet";
import { useData } from "@/contexts/useData";
import { useCardioFields } from "@/hooks/useCardioFields";
import { usePageBack } from "@/hooks/usePageTransitions";
import { musclesLookup } from "@/data/exercise-muscles";
import type { Workout } from "@/data/model";
import { editedSportWorkout, type SportValues } from "@/data/sport";
import { exerciseDisplayName } from "@/lib/exercise-name";
import { errorMessage } from "@/lib/errors";
import { notify } from "@/lib/message-store";
import type { SportDraft } from "@/lib/sport-form";
import { useT } from "@/i18n/useT";

/**
 * Editing a logged sport (v6 §S): the same form it was logged with, so it
 * asks for that sport's own fields (time, and distance, calories or heart
 * rate where the sport has them) instead of sets.
 */
export default function SportWorkoutEditor({
  id,
  workout,
  sport,
}: {
  id: string;
  workout: Workout;
  sport: { exerciseId: string; name: string; values: SportValues };
}) {
  const { t } = useT();
  const { state, save } = useData();
  const { fieldsFor } = useCardioFields();
  const back = usePageBack("/");
  const muscles = useMemo(
    () => musclesLookup(state.records)(sport.exerciseId),
    [state.records, sport.exerciseId],
  );
  const name = exerciseDisplayName(sport.exerciseId, sport.name);
  const [date, setDate] = useState(workout.date);
  const [values, setValues] = useState<SportDraft>(sport.values);
  const [note, setNote] = useState(workout.note ?? "");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { texts: _texts, ...clean } = values;
      await save(
        id,
        "workout",
        editedSportWorkout(workout, { date, values: clean, note }),
      );
      back();
    } catch (error) {
      notify.error(errorMessage(error, t("sport.saveFailed")));
      setBusy(false);
    }
  };
  return (
    <div className="page sport-edit-page">
      <PageHeader
        title={t("workout.editTitle", { name })}
        notices={false}
        leading={<BackButton onClick={back} />}
      />
      <div className="sport-edit-body">
        <SportLogForm
          sport={{
            id: sport.exerciseId,
            name: sport.name,
            category: "Sport",
            custom: !sport.exerciseId.startsWith("builtin:"),
          }}
          fields={fieldsFor(sport.exerciseId, "Sport")}
          muscles={muscles}
          values={values}
          onValues={setValues}
          note={note}
          onNote={setNote}
          busy={busy}
          onSave={() => void submit()}
          dateChip={<DateChip date={date} onDate={setDate} />}
        />
      </div>
    </div>
  );
}
