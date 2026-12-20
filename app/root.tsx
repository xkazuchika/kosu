import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";

import { EntryLayout } from "~/components/entry-layout";

import "./styles/app.css";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=BIZ+UDGothic:wght@400;700&family=BIZ+UDPGothic:wght@400;700&display=swap",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const status = isRouteErrorResponse(error) ? error.status : 500;

  return (
    <EntryLayout
      title={notFound ? "ページが見つかりません" : "エラーが発生しました"}
      lead={
        notFound
          ? "URL が正しいか確認してください。ページが移動または削除された可能性があります。"
          : "処理を完了できませんでした。時間をおいて、もう一度開いてください。続く場合は管理者に連絡してください。"
      }
    >
      <p className="entry-status font-num">エラーコード {status}</p>
      <a className="landing-action entry-submit mt-6" href="/">
        トップページへ戻る
      </a>
    </EntryLayout>
  );
}
