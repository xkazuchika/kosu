import type { ReactNode } from "react";

import { cn } from "~/lib/class-names";

type StatusTone = "danger" | "info" | "success" | "warning";

type StatusMessageProps = {
  children: ReactNode;
  title: string;
  tone?: StatusTone;
};

const toneClasses: Record<StatusTone, string> = {
  danger: "border-red-600 bg-red-50 text-red-900",
  info: "border-indigo-600 bg-indigo-50 text-indigo-950",
  success: "border-emerald-600 bg-emerald-50 text-emerald-950",
  warning: "border-amber-500 bg-amber-50 text-amber-950",
};

const toneLabels: Record<StatusTone, string> = {
  danger: "エラー",
  info: "情報",
  success: "完了",
  warning: "警告",
};

export function StatusMessage({
  children,
  title,
  tone = "info",
}: StatusMessageProps) {
  return (
    <div
      className={cn("rounded-sm border-l-[3px] px-4 py-3", toneClasses[tone])}
      role={tone === "danger" ? "alert" : "status"}
    >
      <h2 className="text-sm font-bold">
        <span className="mr-2 font-normal">{toneLabels[tone]}</span>
        {title}
      </h2>
      <div className="mt-1 text-sm leading-6">{children}</div>
    </div>
  );
}
