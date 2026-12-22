import type { KosuDatabase } from "~/db/client";
import { getPreviousMonth } from "~/lib/time";
import { getMonthlyPeriodState } from "~/services/monthly-cost-close";
import { getMonthlyEffortSubmissionSummary } from "~/services/monthly-effort-submission";

/** 工数がまだ確定していない前月。提出対象者がいない月や、確定済みなら null。 */
export function getUnconfirmedPreviousMonth(
  db: KosuDatabase,
  currentMonth: string,
) {
  const month = getPreviousMonth(currentMonth);
  const { effortStatus } = getMonthlyPeriodState(db, month);
  if (effortStatus === "confirmed") return null;

  const summary = getMonthlyEffortSubmissionSummary(db, month);
  return summary.requiredCount === 0 ? null : { month, effortStatus, summary };
}
