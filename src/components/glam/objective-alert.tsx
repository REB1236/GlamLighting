import { Link } from "@tanstack/react-router";

import { mad } from "@/components/glam/admin-ui";
import { ALERT_ACTION, ALERT_TITLE } from "@/lib/admin/report-text";

type Status = { cumul: number; expected: number; forecast: number; perDayNeeded: number; target: number; openDaysLeft: number };

/** Shown from the 15th of the month when the CA commandé is behind the objective spread over the opening days. */
export function ObjectiveAlert({ status: s }: { status: Status }) {
  return (
    <div className="pro-notice pro-notice-error" role="alert" style={{ marginBottom: "1.5rem" }}>
      <p>
        <strong>{ALERT_TITLE}</strong>
      </p>
      <p>
        CA commandé du mois : {mad(s.cumul)} TTC, alors qu'il fallait être à {mad(s.expected)} à ce jour pour atteindre {mad(s.target)}. Au rythme actuel, le mois
        finirait vers {mad(s.forecast)}. Il faudrait {mad(s.perDayNeeded)} par jour d'ouverture sur les {s.openDaysLeft} jours restants.
      </p>
      <p>
        <strong>{ALERT_ACTION}</strong>{" "}
        <Link to="/pro/admin/rapport-du-soir">Voir le rapport du soir</Link>
      </p>
    </div>
  );
}
