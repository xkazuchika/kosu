import { fireEvent, render, screen } from "@testing-library/react";

import { Badge } from "../../app/components/ui/badge";
import { EmptyState } from "../../app/components/ui/empty-state";
import { Field, SuggestInput } from "../../app/components/ui/form";
import { StatusMessage } from "../../app/components/ui/status-message";

test("badge renders accessible status text", () => {
  render(<Badge tone="warning">未割当あり</Badge>);

  expect(screen.getByText("未割当あり")).toBeInTheDocument();
});

test("empty state explains missing setup data", () => {
  render(
    <EmptyState
      actionHref="/projects/new"
      actionLabel="案件を作成"
      description="案件がまだありません"
      title="案件未登録"
    />,
  );

  expect(
    screen.getByRole("heading", { name: "案件未登録" }),
  ).toBeInTheDocument();
  expect(screen.getByText("案件がまだありません")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "案件を作成" })).toHaveAttribute(
    "href",
    "/projects/new",
  );
});

test("status messages announce errors, results, and notes differently", () => {
  render(
    <>
      <StatusMessage tone="danger">保存できません</StatusMessage>
      <StatusMessage tone="success">保存しました</StatusMessage>
      <StatusMessage role="note">承認済みです</StatusMessage>
    </>,
  );

  expect(screen.getByRole("alert")).toHaveTextContent("保存できません");
  expect(screen.getByRole("status")).toHaveTextContent("保存しました");
  expect(screen.getByRole("note")).toHaveTextContent("承認済みです");
});

test("suggest input links its label to the suggestions and accepts other values", () => {
  render(
    <Field label="部署">
      <SuggestInput name="departmentName" suggestions={["営業部", "開発部"]} />
    </Field>,
  );

  const input = screen.getByLabelText<HTMLInputElement>("部署");
  expect([...input.list!.options].map((option) => option.value)).toEqual([
    "営業部",
    "開発部",
  ]);

  fireEvent.change(input, { target: { value: "新しい部署" } });
  expect(input).toHaveValue("新しい部署");
  expect(input).toBeValid();
});
