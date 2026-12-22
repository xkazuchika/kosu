/** 日別実績入力フォームの、保存前の内容。入力途中の値を保つため、時間も文字列で持つ。 */
export type DailyEffortFormDraft = {
  totalWorkingHours: string;
  rows: DailyEffortFormRow[];
};

export type DailyEffortFormRow = {
  allocationId: string;
  projectId: string;
  taskId: string;
  allocatedHours: string;
  note: string;
};

export function emptyDailyEffortRow(): DailyEffortFormRow {
  return {
    allocationId: "",
    projectId: "",
    taskId: "",
    allocatedHours: "",
    note: "",
  };
}

export function readDailyEffortDraft(formData: FormData): DailyEffortFormDraft {
  const allocationIds = formData.getAll("allocationId").map(String);
  const projectIds = formData.getAll("projectId").map(String);
  const taskIds = formData.getAll("taskId").map(String);
  const hours = formData.getAll("allocatedHours").map(String);
  const notes = formData.getAll("note").map(String);
  const rowCount = Math.max(
    allocationIds.length,
    projectIds.length,
    hours.length,
    notes.length,
  );

  return {
    totalWorkingHours: String(formData.get("totalWorkingHours") ?? ""),
    rows: Array.from({ length: rowCount }, (_, index) => ({
      allocationId: allocationIds[index] ?? "",
      projectId: projectIds[index] ?? "",
      taskId: taskIds[index] ?? "",
      allocatedHours: hours[index] ?? "",
      note: notes[index] ?? "",
    })),
  };
}
