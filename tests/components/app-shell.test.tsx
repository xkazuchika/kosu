import { render, screen } from "@testing-library/react";

import { AppShell } from "../../app/components/app-shell";
import { LoadingState } from "../../app/components/loading-state";

test("member navigation hides administrator-only links", () => {
  render(
    <AppShell role="member" userName="田中">
      <p>本文</p>
    </AppShell>,
  );

  expect(
    screen.getAllByRole("link", { name: "ダッシュボード" }).length,
  ).toBeGreaterThan(0);
  expect(screen.getAllByText("実績").length).toBeGreaterThan(0);
  expect(screen.getAllByText("予定").length).toBeGreaterThan(0);
  expect(screen.getAllByText("分析").length).toBeGreaterThan(0);
  expect(
    screen.getAllByRole("link", { name: "日別工数実績入力" })[0],
  ).toHaveAttribute("href", "/work-logs");
  expect(
    screen.getAllByRole("link", { name: "週次工数実績入力" })[0],
  ).toHaveAttribute("href", "/work-logs/week");
  expect(
    screen.getAllByRole("link", { name: "月別総稼働時間入力" })[0],
  ).toHaveAttribute("href", "/work-logs/month");
  expect(
    screen.getAllByRole("link", { name: "日別予定工数入力" })[0],
  ).toHaveAttribute("href", "/daily-plans");
  expect(
    screen.getAllByRole("link", { name: "自己アサイン" }).length,
  ).toBeGreaterThan(0);
  expect(
    screen.getAllByRole("link", { name: "予定工数対実績工数" }).length,
  ).toBeGreaterThan(0);
  expect(
    screen.queryByRole("link", { name: "メンバー" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "インポート" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "案件財務レビュー" }),
  ).not.toBeInTheDocument();
});

test("administrator navigation shows management links", () => {
  render(
    <AppShell currentPath="/daily-plans" role="admin" userName="管理者">
      <p>本文</p>
    </AppShell>,
  );

  expect(
    screen.getAllByRole("link", { name: "メンバー" }).length,
  ).toBeGreaterThan(0);
  expect(
    screen.getAllByRole("link", { name: "月次予定工数入力" })[0],
  ).toHaveAttribute("href", "/monthly-plans/admin");
  expect(
    screen.getAllByRole("link", { name: "週次工数実績入力" })[0],
  ).toHaveAttribute("href", "/work-logs/week");
  expect(screen.getAllByText("管理").length).toBeGreaterThan(0);
  expect(
    screen.getAllByRole("link", { name: "日別予定工数入力" })[0],
  ).toHaveAttribute("href", "/daily-plans");
  expect(
    screen.getAllByRole("link", { name: "日別予定工数入力" })[0],
  ).toHaveAttribute("aria-current", "page");
  expect(screen.getAllByRole("link", { name: "案件管理" })[0]).toHaveAttribute(
    "href",
    "/projects",
  );
  expect(
    screen.getAllByRole("link", { name: "自己アサイン" }).length,
  ).toBeGreaterThan(0);
  expect(
    screen.getAllByRole("link", { name: "予定工数対実績工数" }).length,
  ).toBeGreaterThan(0);
  expect(
    screen.getAllByRole("link", { name: "案件財務レビュー" }).length,
  ).toBeGreaterThan(0);
  expect(
    screen.getAllByRole("link", { name: "インポート" }).length,
  ).toBeGreaterThan(0);
  expect(
    screen.getByRole("navigation", { name: "メインナビゲーション" }),
  ).toHaveClass("overflow-y-auto");
  expect(
    screen.getAllByRole("link", { name: "日別工数実績入力" }),
  ).toHaveLength(2);
  expect(screen.getByText("メニュー")).toBeInTheDocument();
  expect(screen.queryByText(/2026-07/)).not.toBeInTheDocument();
  expect(screen.getAllByText("kosu").length).toBeGreaterThan(0);
  expect(screen.getByText("管理者")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "ログアウト" }),
  ).toBeInTheDocument();
});

test.each(["member", "admin"] as const)(
  "%s navigation marks only the open planned-versus-actual report",
  (role) => {
    render(
      <AppShell
        currentPath="/reports/daily-planned-vs-actual"
        role={role}
        userName="田中"
      >
        <p>本文</p>
      </AppShell>,
    );

    const current = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    // サイドバーとモバイルメニューに1つずつ。
    expect(current.map((link) => link.textContent)).toEqual([
      "日別予定工数対実績工数",
      "日別予定工数対実績工数",
    ]);
    expect(current[0]).toHaveAttribute(
      "href",
      "/reports/daily-planned-vs-actual",
    );
  },
);

test("loading state announces progress", () => {
  render(<LoadingState label="読み込み中" />);

  expect(
    screen.getByRole("status", { name: "読み込み中" }),
  ).toBeInTheDocument();
});
