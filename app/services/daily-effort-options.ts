import type { KosuDatabase } from "~/db/client";
import { listRecentlyUsedProjectIdsByMember } from "~/db/repositories/effort-allocations";
import { listActiveAssignmentsByMember } from "~/db/repositories/project-assignments";
import { findProjectById } from "~/db/repositories/projects";
import {
  findTaskById,
  listActiveTasksByProject,
} from "~/db/repositories/tasks";
import { addCalendarDays } from "~/lib/time";

/**
 * 日別実績入力で選べる案件とタスク。
 * アサイン解除やアーカイブの後も、保存済みの実績が使っているものは選択肢に残す。
 */
export function getDailyEffortOptions(
  db: KosuDatabase,
  {
    allocations,
    memberId,
    workDate,
  }: {
    allocations: { projectId: string; taskId: string | null }[];
    memberId: string;
    workDate: string;
  },
) {
  const assignedProjectRecords = listActiveAssignmentsByMember(db, memberId)
    .map((a) => findProjectById(db, a.projectId))
    .filter(
      (p): p is NonNullable<typeof p> => p !== undefined && !p.isArchived,
    );
  const assignableProjectIds = new Set(
    assignedProjectRecords.map((project) => project.id),
  );
  const referencedProjectRecords = [
    ...new Set(allocations.map((allocation) => allocation.projectId)),
  ]
    .filter((projectId) => !assignableProjectIds.has(projectId))
    .map((projectId) => findProjectById(db, projectId))
    .filter((p): p is NonNullable<typeof p> => p !== undefined);
  const selectableProjectRecords = [
    ...assignedProjectRecords,
    ...referencedProjectRecords,
  ];
  const activeTasks = selectableProjectRecords.flatMap((project) =>
    listActiveTasksByProject(db, project.id).map((task) => ({
      ...task,
      projectName: project.name,
    })),
  );
  const activeTaskIds = new Set(activeTasks.map((task) => task.id));
  const projectNameById = new Map(
    selectableProjectRecords.map((project) => [project.id, project.name]),
  );
  const referencedTasks = [
    ...new Set(allocations.map((allocation) => allocation.taskId)),
  ]
    .filter(
      (taskId): taskId is string =>
        taskId !== null && !activeTaskIds.has(taskId),
    )
    .map((taskId) => findTaskById(db, taskId))
    .filter((t): t is NonNullable<typeof t> => t !== undefined)
    .map((task) => ({
      ...task,
      projectName: projectNameById.get(task.projectId) ?? "",
    }));

  return {
    projects: sortByRecentUse(db, selectableProjectRecords, memberId, workDate),
    referencedOnlyProjectIds: referencedProjectRecords.map(
      (project) => project.id,
    ),
    tasks: [...activeTasks, ...referencedTasks],
  };
}

/** 直近60日に使った案件を新しい順に先頭へ並べる。ほかの案件の順番は変えない。 */
function sortByRecentUse<T extends { id: string }>(
  db: KosuDatabase,
  projects: T[],
  memberId: string,
  workDate: string,
) {
  const recentOrder = new Map(
    listRecentlyUsedProjectIdsByMember(
      db,
      memberId,
      addCalendarDays(workDate, -60),
    ).map((projectId, index) => [projectId, index]),
  );
  const rank = (project: T) => recentOrder.get(project.id) ?? recentOrder.size;

  return [...projects].sort((a, b) => rank(a) - rank(b));
}
