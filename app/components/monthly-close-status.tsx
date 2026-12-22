import { Link } from "react-router";

import { Badge } from "~/components/ui/badge";
import { StatusMessage } from "~/components/ui/status-message";

type Status = "open" | "in_review" | "confirmed" | "approved";
const statusLabels: Record<Status, string> = {
  open: "工数未確定",
  in_review: "工数レビュー中",
  confirmed: "工数確定済み",
  approved: "原価承認済み",
};

export function MonthlyCloseStatusBadge({
  month,
  status,
  kind = "effort",
}: {
  month?: string;
  status: Status;
  kind?: "effort" | "cost";
}) {
  // 未確定は灰色、レビュー中は山吹、確定・承認は若竹（月末に締め終えた状態）。
  // 原価は「工数確定済み」でもまだ未確認なので灰色のまま。
  const settled =
    kind === "cost"
      ? status === "approved"
      : status !== "open" && status !== "in_review";
  const tone =
    status === "in_review" ? "warning" : settled ? "success" : "neutral";
  const label =
    kind === "cost"
      ? {
          open: "原価未確認",
          in_review: "原価レビュー中",
          approved: "原価承認済み",
          confirmed: "原価未確認",
        }[status]
      : statusLabels[status];
  return (
    <Badge tone={tone}>
      {month ? `${month} · ` : ""}
      {label}
    </Badge>
  );
}

export function MonthlyCloseReadOnlyNotice({
  month,
  status,
}: {
  month: string;
  status: Status;
}) {
  if (status === "open") return null;

  return (
    <StatusMessage tone="warning">
      {month} は「{statusLabels[status]}」のため閲覧のみです。修正する場合は
      <Link
        className="font-semibold text-indigo-700 hover:underline"
        to={`/period-locks?month=${month}`}
      >
        月次締め
      </Link>
      で理由を記録して再オープンしてください。
    </StatusMessage>
  );
}
