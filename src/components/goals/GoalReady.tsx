import { Flag } from "lucide-react";
import { t } from "@/i18n";

/**
 * A lift goal that is ready to test: a green box high on the card, so it
 * reads as a signal rather than one more line. `lift` is the goal's lift
 * ("110 kg × 1"), `name` its exercise.
 */
export default function GoalReady({
  lift,
  name,
}: {
  lift: string;
  name: string;
}) {
  return (
    <p className="goal-ready" role="status">
      <Flag className="goal-ready-icon" size={20} aria-hidden="true" />
      <span className="goal-ready-text">
        <strong>{t("goals.readyTitle")}</strong>
        <span>{t("goals.readyHow", { lift, name })}</span>
      </span>
    </p>
  );
}
