import type { CSSProperties } from "react";

import "~/styles/landing.css";

type LandingPageProps = {
  setupComplete: boolean;
};

type Segments = [project: number, other: number, internal: number];

const DAYS = 30;
const TODAY = 18;
const PLANNED_HOURS = 8;
const SCALE_HOURS = 10;

// 記入例: 1日を火曜日として、土日は空欄、今日より後は予定だけが入っている月。
const recorded: Record<number, Segments> = {
  1: [5, 2, 1],
  2: [4, 3, 1],
  3: [6, 2, 0.5],
  4: [5, 2.5, 0.5],
  7: [3, 4, 1],
  8: [6, 1, 1],
  9: [5, 3, 1.5],
  10: [4, 3, 1],
  11: [7, 1, 0],
  14: [5, 2, 1],
  15: [4, 4, 1],
  16: [6, 2, 1],
  17: [3, 4, 1],
  18: [5, 2, 0.5],
};

function isWeekend(day: number) {
  const weekday = (day + 1) % 7;
  return weekday === 0 || weekday === 6;
}

const days = Array.from({ length: DAYS }, (_, index) => {
  const day = index + 1;
  const weekend = isWeekend(day);
  return {
    day,
    weekend,
    future: day > TODAY,
    planned: weekend ? 0 : PLANNED_HOURS,
    segments: recorded[day],
  };
});

const plannedTotal = days.reduce((sum, item) => sum + item.planned, 0);
const actualTotal = days.reduce(
  (sum, item) =>
    sum + (item.segments ? item.segments.reduce((a, b) => a + b, 0) : 0),
  0,
);

const segmentColors = ["#3557A0", "#5E9A6B", "#D9A63A"] as const;
const legend = ["案件A", "案件B", "社内作業"] as const;

const notes = [
  { day: 3, text: "毎日、案件ごとに実績を入力" },
  { day: TODAY, text: "今日。予定との差を確認", today: true },
  { day: DAYS, text: "月末に提出して、工数を確定" },
] as const;

function percent(hours: number) {
  return `${(hours / SCALE_HOURS) * 100}%`;
}

function formatHours(hours: number) {
  return Number.isInteger(hours) ? `${hours}` : hours.toFixed(1);
}

export function LandingPage({ setupComplete }: LandingPageProps) {
  return (
    <main className="landing min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-5 pt-8 pb-10 sm:px-8 sm:pt-12">
        <p className="landing-wordmark" aria-label="kosu">
          <span className="landing-mark" aria-hidden="true" />
          kosu
        </p>

        <section className="mt-14 max-w-2xl sm:mt-20">
          <h1 className="landing-title">
            毎日の工数を記録して、月末に締める。
          </h1>
          <p className="landing-lead mt-6">
            kosu
            は、小さなチームが自分たちのサーバーで使う工数管理ツールです。月の予定、日々の実績、案件ごとの配分をひとつにまとめます。
          </p>
          <div className="mt-8">
            {setupComplete ? (
              <a className="landing-action" href="/login">
                ログイン
              </a>
            ) : (
              <>
                <a className="landing-action" href="/setup">
                  初期セットアップを始める
                </a>
                <p className="landing-hint mt-3">
                  ワークスペースはまだありません。最初の管理者を登録すると使い始められます。
                </p>
              </>
            )}
          </div>
        </section>

        <figure className="landing-sheet mt-14 sm:mt-20">
          <figcaption className="landing-sheet-head">
            <span>ひと月の記入例</span>
            <span className="landing-num">
              予定 {plannedTotal}時間 / 実績 {formatHours(actualTotal)}時間
            </span>
          </figcaption>

          <div
            className="landing-grid"
            role="img"
            aria-label={`ひと月の記入例。1日から${TODAY}日までは案件ごとの実績が入力され、${TODAY + 1}日以降は予定だけが入っています。`}
          >
            {days.map((item) => (
              <div
                key={item.day}
                className="landing-day"
                data-weekend={item.weekend || undefined}
                data-fifth={item.day % 5 === 0 || undefined}
                data-today={item.day === TODAY || undefined}
              >
                {item.planned > 0 ? (
                  <span
                    className="landing-plan"
                    style={{ height: percent(item.planned) }}
                  />
                ) : null}
                {item.segments ? (
                  <span
                    className="landing-bar"
                    style={{ "--i": item.day } as CSSProperties}
                  >
                    {item.segments.map((hours, index) => (
                      <span
                        key={legend[index]}
                        style={{
                          height: percent(hours),
                          background: segmentColors[index],
                        }}
                      />
                    ))}
                  </span>
                ) : null}
              </div>
            ))}
          </div>

          <div className="landing-axis landing-num" aria-hidden="true">
            {days.map((item) => (
              <span key={item.day}>
                {item.day === 1 || item.day % 5 === 0 ? item.day : ""}
              </span>
            ))}
          </div>

          <ol className="landing-notes">
            {notes.map((note) => (
              <li
                key={note.day}
                style={{ "--at": (note.day - 0.5) / DAYS } as CSSProperties}
                data-day={note.day}
                data-today={"today" in note || undefined}
              >
                {note.text}
              </li>
            ))}
          </ol>

          <ul className="landing-legend">
            {legend.map((label, index) => (
              <li key={label}>
                <span
                  className="landing-swatch"
                  style={{ background: segmentColors[index] }}
                />
                {label}
              </li>
            ))}
            <li>
              <span className="landing-swatch" data-plan />
              予定
            </li>
          </ul>
        </figure>

        <footer className="landing-foot mt-auto pt-14">
          kosu は MIT
          ライセンスのオープンソースです。入力したデータは、このサーバーのデータベースに保存されます。
        </footer>
      </div>
    </main>
  );
}
