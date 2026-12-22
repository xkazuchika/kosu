import { Link } from "react-router";

import { StatusMessage } from "~/components/ui/status-message";
import type { DashboardData } from "~/services/dashboard";

const linkClassName = "font-semibold underline";

/** 前月の締め残し。月が変わっても、提出と確定が終わるまでダッシュボードに残す。 */
export function PreviousMonthNotice({
  previousMonth: { isOwnSubmissionMissing, month, team },
}: {
  previousMonth: NonNullable<DashboardData["previousMonth"]>;
}) {
  return (
    <div className="space-y-3">
      {isOwnSubmissionMissing ? (
        <StatusMessage role="note" tone="warning">
          あなたの {month} の月次工数は、まだ提出されていません。
          <Link
            className={`ml-2 ${linkClassName}`}
            to={`/work-logs/month?month=${month}`}
          >
            {month} を確認して提出
          </Link>
        </StatusMessage>
      ) : null}
      {team ? (
        <StatusMessage role="note" tone="warning">
          {month} の工数は
          {team.isInReview ? "レビュー中で、まだ" : "まだ"}
          確定していません（提出済み {team.submitted} / {team.required} 名）。
          {team.drafts.length > 0 ? (
            <>
              未提出:{" "}
              {team.drafts.map((draft, index) => (
                <span key={draft.memberId}>
                  {index > 0 ? "、" : ""}
                  <Link className={linkClassName} to={draft.href}>
                    {draft.displayName}
                  </Link>
                </span>
              ))}
              。
            </>
          ) : null}
          <Link
            className={`ml-2 ${linkClassName}`}
            to={`/period-locks?month=${month}`}
          >
            {month} の月次締めを開く
          </Link>
        </StatusMessage>
      ) : null}
    </div>
  );
}
