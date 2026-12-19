import { render, screen } from "@testing-library/react";

import { LandingPage } from "../../app/components/landing-page";

test("before setup, the landing page offers only initial setup", () => {
  render(<LandingPage setupComplete={false} />);

  expect(
    screen.getByRole("heading", {
      name: "毎日の工数を記録して、月末に締める。",
    }),
  ).toBeInTheDocument();
  expect(screen.getByText(/小さなチーム/)).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "初期セットアップを始める" }),
  ).toHaveAttribute("href", "/setup");
  expect(screen.queryByRole("link", { name: "ログイン" })).toBeNull();
});

test("after setup, the landing page offers only login", () => {
  render(<LandingPage setupComplete />);

  expect(screen.getByRole("link", { name: "ログイン" })).toHaveAttribute(
    "href",
    "/login",
  );
  expect(
    screen.queryByRole("link", { name: "初期セットアップを始める" }),
  ).toBeNull();
});

test("the sample month is described for assistive technology", () => {
  render(<LandingPage setupComplete />);

  expect(
    screen.getByRole("img", { name: /ひと月の記入例/ }),
  ).toBeInTheDocument();
  expect(
    screen.getAllByRole("listitem").map((item) => item.textContent),
  ).toEqual(
    expect.arrayContaining([
      "毎日、案件ごとに実績を入力",
      "今日。予定との差を確認",
      "月末に提出して、工数を確定",
    ]),
  );
});
