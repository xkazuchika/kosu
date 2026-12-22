import { cn } from "~/lib/class-names";

type MetricProps = {
  label: string;
  size?: "md" | "sm";
  tone?: "neutral" | "warning";
  value: string;
};

/** 項目名と数字を1つずつ示す枠。金額など長い値を並べるときは sm を使う。 */
export function Metric({
  label,
  size = "md",
  tone = "neutral",
  value,
}: MetricProps) {
  return (
    <div
      className={cn(
        "rounded-sm border border-slate-200 bg-slate-50",
        size === "sm" ? "p-3" : "p-4",
      )}
    >
      <p className="text-xs font-bold text-slate-500">{label}</p>
      <p
        className={cn(
          "mt-1 font-bold",
          size === "sm" ? "text-lg" : "text-2xl",
          tone === "warning" ? "text-amber-700" : "text-slate-950",
        )}
      >
        {value}
      </p>
    </div>
  );
}
