import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Banknote,
  CalendarClock,
  CalendarRange,
  ChartNoAxesCombined,
  ClipboardList,
  FolderKanban,
  Gauge,
  Home,
  Import,
  Menu,
  Settings,
  ShieldCheck,
  UserRoundPlus,
  Users,
} from "lucide-react";

import { cn } from "~/lib/class-names";

type Role = "admin" | "member";

type AppShellProps = {
  children: ReactNode;
  currentPath?: string;
  role: Role;
  userName: string;
};

type NavigationSection = {
  items: { href: string; icon: LucideIcon; label: string }[];
  label: string;
};

const memberNavigation: NavigationSection[] = [
  {
    label: "",
    items: [{ href: "/dashboard", icon: Home, label: "ダッシュボード" }],
  },
  {
    label: "実績",
    items: [
      { href: "/work-logs", icon: ClipboardList, label: "日別工数実績入力" },
      {
        href: "/work-logs/week",
        icon: CalendarClock,
        label: "週次工数実績入力",
      },
      {
        href: "/work-logs/month",
        icon: CalendarClock,
        label: "月別総稼働時間入力",
      },
    ],
  },
  {
    label: "予定",
    items: [
      {
        href: "/daily-plans",
        icon: ChartNoAxesCombined,
        label: "日別予定工数入力",
      },
      { href: "/monthly-plans", icon: Gauge, label: "月次予定工数" },
    ],
  },
  {
    label: "分析",
    items: [
      {
        href: "/reports/planned-vs-actual",
        icon: BarChart3,
        label: "予定工数対実績工数",
      },
      {
        href: "/reports/daily-planned-vs-actual",
        icon: CalendarRange,
        label: "日別予定工数対実績工数",
      },
      {
        href: "/reports",
        icon: ChartNoAxesCombined,
        label: "工数実績レポート",
      },
    ],
  },
  {
    label: "案件",
    items: [
      { href: "/projects", icon: FolderKanban, label: "担当案件" },
      { href: "/self-assign", icon: UserRoundPlus, label: "自己アサイン" },
    ],
  },
];

const administratorNavigation: NavigationSection[] = [
  {
    label: "",
    items: [{ href: "/dashboard", icon: Home, label: "ダッシュボード" }],
  },
  {
    label: "実績",
    items: [
      { href: "/work-logs", icon: ClipboardList, label: "日別工数実績入力" },
      {
        href: "/work-logs/week",
        icon: CalendarClock,
        label: "週次工数実績入力",
      },
      {
        href: "/work-logs/month",
        icon: CalendarClock,
        label: "月別総稼働時間入力",
      },
    ],
  },
  {
    label: "予定",
    items: [
      {
        href: "/daily-plans",
        icon: ChartNoAxesCombined,
        label: "日別予定工数入力",
      },
      { href: "/monthly-plans/admin", icon: Gauge, label: "月次予定工数入力" },
    ],
  },
  {
    label: "分析",
    items: [
      {
        href: "/reports/planned-vs-actual",
        icon: BarChart3,
        label: "予定工数対実績工数",
      },
      {
        href: "/reports/daily-planned-vs-actual",
        icon: CalendarRange,
        label: "日別予定工数対実績工数",
      },
      {
        href: "/reports",
        icon: ChartNoAxesCombined,
        label: "工数実績レポート",
      },
      {
        href: "/reports/project-financials",
        icon: Banknote,
        label: "案件財務レビュー",
      },
    ],
  },
  {
    label: "案件",
    items: [
      { href: "/projects", icon: FolderKanban, label: "案件管理" },
      { href: "/self-assign", icon: UserRoundPlus, label: "自己アサイン" },
    ],
  },
  {
    label: "管理",
    items: [
      { href: "/period-locks", icon: ShieldCheck, label: "月次締め" },
      { href: "/members", icon: Users, label: "メンバー" },
      { href: "/imports", icon: Import, label: "インポート" },
      { href: "/settings", icon: Settings, label: "設定" },
    ],
  },
];

export function AppShell({
  children,
  currentPath = "/dashboard",
  role,
  userName,
}: AppShellProps) {
  const navigation =
    role === "admin" ? administratorNavigation : memberNavigation;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-slate-50 px-4 py-6 md:flex">
        <div className="shrink-0 px-3">
          <Brand />
        </div>
        <Navigation currentPath={currentPath} navigation={navigation} />
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur md:px-8">
          <div className="flex items-center justify-between gap-4 md:justify-end">
            <div className="md:hidden">
              <Brand />
            </div>
            <div className="flex items-center gap-3">
              <a
                className="text-sm font-bold text-slate-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                href="/profile"
                title="プロフィールを開く"
              >
                {userName}
              </a>
              <form action="/logout" method="post">
                <button
                  className="rounded-sm border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 hover:border-slate-500 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                  type="submit"
                >
                  ログアウト
                </button>
              </form>
            </div>
          </div>
          <MobileNavigation currentPath={currentPath} navigation={navigation} />
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

function Brand() {
  return (
    <a
      className="inline-flex items-center gap-2 rounded-sm text-lg font-bold tracking-[0.04em] text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
      href="/dashboard"
    >
      <span className="kosu-mark" aria-hidden="true" />
      kosu
    </a>
  );
}

function SectionLabel({ label }: { label: string }) {
  if (!label) return null;

  return (
    <p className="border-b border-slate-200 px-3 pb-1 text-xs font-bold text-slate-500">
      {label}
    </p>
  );
}

function Navigation({
  currentPath,
  navigation,
}: {
  currentPath: string;
  navigation: NavigationSection[];
}) {
  return (
    <nav
      aria-label="メインナビゲーション"
      className="mt-8 min-h-0 flex-1 space-y-5 overflow-y-auto pb-4 pr-1"
    >
      {navigation.map((section) => (
        <section key={section.label || "home"}>
          <SectionLabel label={section.label} />
          <div className="mt-1.5 grid gap-0.5">
            {section.items.map((item) => (
              <NavigationLink
                currentPath={currentPath}
                item={item}
                key={item.href}
              />
            ))}
          </div>
        </section>
      ))}
    </nav>
  );
}

function MobileNavigation({
  currentPath,
  navigation,
}: {
  currentPath: string;
  navigation: NavigationSection[];
}) {
  return (
    <details className="mt-3 rounded-sm border border-slate-200 bg-white p-2 md:hidden">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-sm px-3 py-2 text-sm font-bold text-slate-800 marker:hidden">
        <Menu aria-hidden className="h-4 w-4 text-slate-500" />
        メニュー
      </summary>
      <div className="grid gap-4 px-1 pb-2 pt-3">
        {navigation.map((section) => (
          <section key={section.label || "home"}>
            <SectionLabel label={section.label} />
            <div className="mt-1.5 grid gap-0.5">
              {section.items.map((item) => (
                <NavigationLink
                  currentPath={currentPath}
                  item={item}
                  key={item.href}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </details>
  );
}

function NavigationLink({
  currentPath,
  item,
}: {
  currentPath: string;
  item: NavigationSection["items"][number];
}) {
  const active = isActiveNavigationItem(currentPath, item.href);
  const Icon = item.icon;

  return (
    <a
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative inline-flex items-center gap-3 rounded-sm px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600",
        active
          ? "bg-white font-bold text-slate-900 before:absolute before:inset-y-1 before:left-0 before:w-[3px] before:bg-slate-900"
          : "text-slate-600 hover:bg-white hover:text-slate-900",
      )}
      href={item.href}
    >
      <Icon
        aria-hidden
        className={cn(
          "h-4 w-4 shrink-0",
          active
            ? "text-slate-900"
            : "text-slate-400 group-hover:text-slate-600",
        )}
      />
      <span>{item.label}</span>
    </a>
  );
}
function isActiveNavigationItem(currentPath: string, href: string) {
  if (currentPath === href) return true;
  if (href === "/work-logs")
    return /^\/work-logs\/\d{4}-\d{2}-\d{2}$/.test(currentPath);
  if (href === "/projects") return currentPath.startsWith("/projects/");
  if (href === "/members") return currentPath.startsWith("/members/");
  if (href === "/monthly-plans/admin")
    return currentPath.startsWith("/monthly-plans/admin");
  return false;
}
