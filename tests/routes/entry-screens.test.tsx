import { render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";

import Login from "../../app/routes/login";
import Setup from "../../app/routes/setup";

type EntryProps = { actionData?: { error: string } };

function renderEntry(element: ReactElement) {
  const router = createMemoryRouter([{ path: "/", element }]);
  return render(<RouterProvider router={router} />);
}

function renderLogin(props: EntryProps = {}) {
  const Screen = Login as unknown as (props: EntryProps) => ReactElement;
  return renderEntry(<Screen {...props} />);
}

function renderSetup(props: EntryProps = {}) {
  const Screen = Setup as unknown as (props: EntryProps) => ReactElement;
  return renderEntry(<Screen {...props} />);
}

test("the login screen links back to the landing page", () => {
  renderLogin();

  expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "kosu トップページ" }),
  ).toHaveAttribute("href", "/");
  expect(screen.getByLabelText("メールアドレス")).toHaveAttribute(
    "autocomplete",
    "username",
  );
  expect(screen.getByLabelText("パスワード")).toHaveAttribute(
    "autocomplete",
    "current-password",
  );
  expect(screen.getByRole("button", { name: "ログイン" })).toHaveAttribute(
    "type",
    "submit",
  );
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a failed login is announced as an alert", () => {
  renderLogin({
    actionData: { error: "メールアドレスまたはパスワードが正しくありません。" },
  });

  expect(screen.getByRole("alert")).toHaveTextContent(
    "メールアドレスまたはパスワードが正しくありません。",
  );
});

test("the setup screen groups workspace and administrator fields", () => {
  renderSetup();

  const workspace = screen.getByRole("group", { name: "ワークスペース" });
  const administrator = screen.getByRole("group", { name: "管理者" });

  expect(within(workspace).getByLabelText("ワークスペース名")).toBeRequired();
  expect(within(workspace).getByLabelText("タイムゾーン")).toHaveValue(
    "Asia/Tokyo",
  );
  expect(
    within(administrator).getByLabelText("管理者パスワード"),
  ).toHaveAccessibleDescription("8文字以上");
  expect(
    screen.getByRole("button", { name: "セットアップを完了する" }),
  ).toBeInTheDocument();
});
