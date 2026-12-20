import type { Route } from "./+types/home";

import { entryFontLinks } from "~/components/entry-layout";
import { LandingPage } from "~/components/landing-page";
import { createDatabaseConnection } from "~/db/client";
import { isSetupComplete } from "~/services/auth";

export const meta: Route.MetaFunction = () => [
  { title: "kosu" },
  {
    name: "description",
    content: "小規模チーム向けの軽量なセルフホストOSS工数管理ツール",
  },
];

export const links: Route.LinksFunction = () => entryFontLinks;

export const loader = async () => {
  const { db, sqlite } = createDatabaseConnection();

  try {
    return { setupComplete: isSetupComplete(db) };
  } finally {
    sqlite.close();
  }
};

export default function Home({ loaderData }: Route.ComponentProps) {
  return <LandingPage setupComplete={loaderData.setupComplete} />;
}
