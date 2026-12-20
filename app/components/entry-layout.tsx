import type { ReactNode } from "react";

import "~/styles/landing.css";

// トップ・ログイン・初期セットアップの入口画面で共通に読み込む書体。
export const entryFontLinks = [
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=BIZ+UDGothic:wght@700&family=BIZ+UDPGothic:wght@400;700&display=swap",
  },
];

export function Wordmark() {
  return (
    <>
      <span className="landing-mark" aria-hidden="true" />
      kosu
    </>
  );
}

type EntryLayoutProps = {
  title: string;
  lead?: ReactNode;
  error?: string;
  children: ReactNode;
};

export function EntryLayout({
  title,
  lead,
  error,
  children,
}: EntryLayoutProps) {
  return (
    <main className="landing entry min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-md flex-col px-5 pt-8 pb-10 sm:pt-12">
        <a
          className="landing-wordmark entry-home"
          href="/"
          aria-label="kosu トップページ"
        >
          <Wordmark />
        </a>

        <section className="entry-sheet mt-10 sm:mt-14">
          <h1 className="entry-title">{title}</h1>
          {lead ? <p className="entry-lead">{lead}</p> : null}
          {error ? (
            <p className="entry-alert" role="alert">
              {error}
            </p>
          ) : null}
          <div className="entry-form">{children}</div>
        </section>
      </div>
    </main>
  );
}
