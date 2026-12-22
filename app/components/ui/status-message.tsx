import type { ReactNode } from "react";

import { cn } from "~/lib/class-names";

type StatusTone = "danger" | "info" | "success" | "warning";

type StatusMessageProps = {
  children: ReactNode;
  className?: string;
  /** 操作の結果ではなく、常に表示する説明には note を使う。 */
  role?: "alert" | "note" | "status";
  tone?: StatusTone;
};

const toneClasses: Record<StatusTone, string> = {
  danger: "border-red-600 bg-red-50 text-red-900",
  info: "border-indigo-600 bg-indigo-50 text-indigo-950",
  success: "border-emerald-600 bg-emerald-50 text-emerald-950",
  warning: "border-amber-500 bg-amber-50 text-amber-950",
};

/** 色だけに頼らないよう、何が起きたかは本文に書く。 */
export function StatusMessage({
  children,
  className,
  tone = "info",
  role = tone === "danger" ? "alert" : "status",
}: StatusMessageProps) {
  return (
    <p
      className={cn(
        "rounded-sm border-l-[3px] px-4 py-3 text-sm leading-6",
        toneClasses[tone],
        className,
      )}
      role={role}
    >
      {children}
    </p>
  );
}
