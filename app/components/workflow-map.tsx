import { Route as RouteIcon } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

export function WorkflowMap() {
  const steps = [
    { label: "準備", text: "案件とメンバーを登録する" },
    { label: "予定", text: "月と日の予定工数を入れる" },
    { label: "実績", text: "毎日の実績工数を入れる" },
    { label: "確認", text: "予定と実績を比べ、月末に締める" },
  ];

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <RouteIcon aria-hidden className="h-4 w-4 text-slate-500" />
          <CardTitle>作業の流れ</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <ol className="grid">
          {steps.map((step, index) => (
            <li
              className="flex items-center gap-3 border-b border-slate-200 px-1 py-2 last:border-b-0"
              key={step.label}
            >
              <span
                aria-hidden
                className="font-num flex h-7 w-7 flex-none items-center justify-center rounded-sm border border-slate-300 text-sm font-bold text-slate-700"
              >
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-900">
                  {step.label}
                </span>
                <span className="block text-xs text-slate-500">
                  {step.text}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
