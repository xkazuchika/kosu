import { useState } from "react";
import { Form } from "react-router";

import { Button } from "~/components/ui/button";
import { Field, Input, Select } from "~/components/ui/form";
import {
  emptyDailyEffortRow,
  type DailyEffortFormDraft,
  type DailyEffortFormRow,
} from "~/lib/daily-effort-draft";
import { useIsHydrated } from "~/lib/use-is-hydrated";

type EditorRow = DailyEffortFormRow & { key: string };

export function DailyEntryEditor({
  activeTasks,
  assignedProjects,
  initialDraft,
  isLocked,
  projectEffortContext,
  referencedOnlyProjectIds,
}: {
  activeTasks: {
    id: string;
    name: string;
    projectId: string;
    isArchived: boolean;
  }[];
  assignedProjects: { id: string; name: string; isArchived: boolean }[];
  initialDraft: DailyEffortFormDraft;
  isLocked: boolean;
  projectEffortContext: Record<
    string,
    { plannedHours: number; actualHours: number; balanceHours: number }
  >;
  referencedOnlyProjectIds: string[];
}) {
  const isHydrated = useIsHydrated();
  const [totalWorkingHours, setTotalWorkingHours] = useState(
    initialDraft.totalWorkingHours,
  );
  const [rows, setRows] = useState<EditorRow[]>(() =>
    (initialDraft.rows.length > 0
      ? initialDraft.rows
      : [emptyDailyEffortRow()]
    ).map((row, index) => ({
      ...row,
      key: `${row.allocationId || "new"}-${index}`,
    })),
  );
  const total = Number(totalWorkingHours) || 0;
  const allocated = rows.reduce(
    (sum, row) => sum + (Number(row.allocatedHours) || 0),
    0,
  );
  const remaining = total - allocated;
  const referencedOnly = new Set(referencedOnlyProjectIds);

  function updateRow(key: string, values: Partial<EditorRow>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...values } : row)),
    );
  }

  return (
    <Form className="space-y-5" data-entry-ready={isHydrated} method="post">
      {/* Enter キーでは最初の送信ボタンが動く。下書きではなく保存になるように置く。 */}
      <button
        aria-hidden="true"
        className="sr-only"
        disabled={isLocked}
        name="intent"
        tabIndex={-1}
        type="submit"
        value="saveDay"
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <Field label="実際の総稼働時間（0.25h 単位）">
          <Input
            disabled={isLocked}
            min="0.25"
            name="totalWorkingHours"
            onChange={(event) => setTotalWorkingHours(event.target.value)}
            step="0.25"
            type="number"
            value={totalWorkingHours}
            required
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={isLocked}
            formNoValidate
            name="intent"
            type="submit"
            value="draftPlan"
            variant="outline"
          >
            今日の予定から下書き
          </Button>
          <Button
            disabled={isLocked}
            formNoValidate
            name="intent"
            type="submit"
            value="draftRecent"
            variant="outline"
          >
            直近勤務日から下書き
          </Button>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
        <span>
          総稼働: <strong>{total}h</strong>
        </span>
        <span>
          割当済み: <strong>{allocated}h</strong>
        </span>
        <span
          className={remaining === 0 ? "text-emerald-700" : "text-amber-700"}
        >
          <strong>
            {remaining === 0
              ? "割当完了"
              : remaining > 0
                ? `未割当 ${remaining}h`
                : `超過 ${Math.abs(remaining)}h`}
          </strong>
        </span>
      </div>

      {assignedProjects.length === 0 ? (
        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          アサインされている案件がありません。管理者にアサインを依頼するか、セルフアサインで案件を追加してください。
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">案件</th>
              <th className="px-3 py-2">タスク</th>
              <th className="px-3 py-2">実績時間</th>
              <th className="px-3 py-2">備考</th>
              <th className="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => {
              const progress = projectEffortContext[row.projectId];
              const projectTasks = activeTasks.filter(
                (task) => task.projectId === row.projectId,
              );
              return (
                <tr
                  className="border-t border-slate-100 align-top"
                  key={row.key}
                >
                  <td className="min-w-52 px-3 py-3">
                    <input
                      name="allocationId"
                      type="hidden"
                      value={row.allocationId}
                    />
                    <Select
                      aria-label={`案件 ${rowIndex + 1}`}
                      disabled={isLocked}
                      name="projectId"
                      onChange={(event) =>
                        updateRow(row.key, {
                          projectId: event.target.value,
                          taskId: "",
                        })
                      }
                      value={row.projectId}
                    >
                      <option value="">選択</option>
                      {assignedProjects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                          {referencedOnly.has(project.id)
                            ? `（${project.isArchived ? "アーカイブ済み" : "アサイン解除済み"}）`
                            : ""}
                        </option>
                      ))}
                    </Select>
                    {progress ? (
                      <p className="mt-1 text-xs text-slate-500">
                        今月 {progress.actualHours} / {progress.plannedHours}h ·
                        残り {progress.balanceHours}h
                      </p>
                    ) : null}
                  </td>
                  <td className="min-w-44 px-3 py-3">
                    <Select
                      aria-label={`タスク ${rowIndex + 1}`}
                      disabled={isLocked || !row.projectId}
                      name="taskId"
                      onChange={(event) =>
                        updateRow(row.key, { taskId: event.target.value })
                      }
                      value={row.taskId}
                    >
                      <option value="">未指定</option>
                      {projectTasks.map((task) => (
                        <option key={task.id} value={task.id}>
                          {task.name}
                          {task.isArchived ? "（アーカイブ済み）" : ""}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="min-w-36 px-3 py-3">
                    <Input
                      aria-label={`実績時間 ${rowIndex + 1}`}
                      disabled={isLocked}
                      min="0.25"
                      name="allocatedHours"
                      onChange={(event) =>
                        updateRow(row.key, {
                          allocatedHours: event.target.value,
                        })
                      }
                      step="0.25"
                      type="number"
                      value={row.allocatedHours}
                    />
                    <Button
                      className="mt-1 px-2 py-1 text-xs"
                      disabled={isLocked || remaining <= 0 || !row.projectId}
                      onClick={() =>
                        updateRow(row.key, {
                          allocatedHours: String(
                            (Number(row.allocatedHours) || 0) + remaining,
                          ),
                        })
                      }
                      variant="ghost"
                    >
                      残りを全部
                    </Button>
                  </td>
                  <td className="min-w-48 px-3 py-3">
                    <Input
                      aria-label={`備考 ${rowIndex + 1}`}
                      disabled={isLocked}
                      name="note"
                      onChange={(event) =>
                        updateRow(row.key, { note: event.target.value })
                      }
                      type="text"
                      value={row.note}
                    />
                  </td>
                  <td className="px-3 py-3">
                    <Button
                      disabled={isLocked || rows.length === 1}
                      onClick={() =>
                        setRows((current) =>
                          current.filter((item) => item.key !== row.key),
                        )
                      }
                      variant="outline"
                    >
                      行を削除
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button
          disabled={isLocked}
          onClick={() =>
            setRows((current) => [
              ...current,
              {
                ...emptyDailyEffortRow(),
                key: `new-${Date.now()}-${current.length}`,
              },
            ])
          }
          variant="outline"
        >
          行を追加
        </Button>
        <Button
          disabled={isLocked}
          name="intent"
          type="submit"
          value="saveDay"
          variant="primary"
        >
          実績をまとめて保存
        </Button>
      </div>
      <p className="text-xs text-slate-500">
        総稼働時間は実際に働いた時間です。8時間固定ではなく、短時間勤務や残業をそのまま入力できます。
      </p>
    </Form>
  );
}
