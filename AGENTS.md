# Repository Guidelines

kosu is a Japanese-first, self-hosted effort-management app for small teams: React Router 8 (framework mode, SSR), SQLite via better-sqlite3 and Drizzle ORM, Tailwind CSS 4. It runs as a single process against one SQLite file. UI copy, docs, and commit summaries are in Japanese.

## Project Structure & Module Organization

Application code lives in `app/`: route modules in `routes/`, shared UI in `components/`, business logic in `services/`, SQLite access in `db/`, and utilities in `lib/`. Tests mirror these areas under `tests/`. Drizzle migrations are committed in `drizzle/`, maintenance scripts in `scripts/`, and documentation in `docs/`. Current requirements live in `openspec/specs/`; proposals in `openspec/changes/` may describe future work, while `archive/` is historical. OpenSpec tool directories (`.agents/`, `.codex/`, `.opencode/`, `.claude/skills/`) are generated locally and are not tracked.

## Architecture

- **Routing**: routes are declared explicitly in `app/routes.ts`, not by file convention. Public routes are `/` (landing), `/setup`, `/login`, `/logout`, and `/health`. Every other page is nested under the `routes/app-layout.tsx` layout, whose loader redirects to `/login` without a session and renders `AppShell` (the role-aware sidebar).
- **Database access**: each loader and action opens its own connection with `createDatabaseConnection()` (`app/db/client.ts`) and closes `sqlite` in a `finally` block. The data directory comes from `KOSU_DATA_DIR` (default `./data`). Repositories in `app/db/repositories/` wrap Drizzle queries. Drizzle's `.get()` returns `undefined` when no row matches, not `null`, so test for existence with `!== undefined` or truthiness.
- **Screen structure**: a route module holds the loader, action, and page layout. When a screen grows, move data assembly and writes into `app/services/` (for example `dashboard.ts`, `daily-effort-entry.ts`) and large page sections into `app/components/`, which may import only types from services.
- **Authorization**: use `requireAuth` or `requireAdministrator` from `app/services/auth.ts`, and `resolveTargetMember` when a page accepts a `memberId`: only administrators can select someone else. Before member records reach non-administrator views, strip hourly cost and password data with `withoutMemberFinancials`.
- **Monthly protection**: once a month's effort is in review or confirmed, it is read-only. Writes that touch a month must go through `requireUnlockedMonth` or `runInUnlockedMonthTransaction` (`app/services/period-lock.ts`), which throw a 423 response for protected months. Actual-effort writes also invalidate that member's submitted monthly submission. Imports apply the same checks atomically.
- **Dates and hours**: "today" and "current month" come from the workspace time zone via `getCalendarDate` and `getCalendarMonth` in `app/lib/time.ts`, never from `new Date().toISOString()`. Read a `month` parameter with `resolveMonth`, and show variances with `formatSignedHours`. Hours are quarter-hour values capped at 24 per day, validated with the helpers in the same file.
- **Visual design**: `app/styles/app.css` overrides Tailwind's `slate`, `indigo`, `sky`, `emerald`, `amber`, `red`, and `rose` palettes, along with radius and shadow tokens, to produce the "graph-paper timesheet" look:
  - `slate` runs from paper and grid lines to navy ink.
  - `indigo` is the primary action color.
  - `emerald` means done, `amber` means today or a warning, and `red` means an error.

  Build screens from `app/components/ui/`: `Field` with `Input` or `Select` for labelled controls, `StatusMessage` for results and notices, `Metric` for a labelled figure, and `Badge`, `Card`, `DataTable`, and `EmptyState`. Use these existing utility classes rather than new hex values, and keep form-control borders at `slate-300` or darker (3:1 contrast). The landing, login, setup, and error screens use `EntryLayout` (`app/components/entry-layout.tsx`) with `app/styles/landing.css`. Fonts are BIZ UDPGothic and BIZ UDGothic, loaded from Google Fonts in `app/root.tsx`.

- **Installers**: `install.bat`, `start.bat`, and `npm run setup:local` / `start:local` share `scripts/install/`. They generate `.env` with a random secret and check the Node.js version in `scripts/install/common.mjs`. `start:local` and the Docker entry (`container.mjs`) run the server as a child process through `runServer` in `start.mjs`. The parent makes the automatic daily backup and writes `backup-status.json` in the data directory; screens read only that file. `npm run dev` and `npm start` do neither.

## Build, Test, and Development Commands

- `npm install` installs dependencies. Node.js 26.x is required (`engines` `^26.0.0`) for development, CI, Docker, and Windows installation, and is pinned in `.node-version`, which CI reads. The upper bound follows the Node.js versions `better-sqlite3` supports; keep the Dockerfile and the installer check in `scripts/install/common.mjs` in step.
- `npm run dev` applies migrations, then starts the React Router development server.
- `npm run build` creates the production client and server bundles.
- `npm start` serves the completed build from `build/server/index.js` through `scripts/serve-build.mjs`, which adds the host of `KOSU_PUBLIC_URL` to the allowed form origins. React Router rejects every POST behind an HTTPS proxy without it.
- `npm test` runs the Vitest suite once; `npm run test:watch` supports local iteration. To run a single file or test, use `npx vitest run tests/routes/dashboard.test.ts -t "<test name>"`.
- `npm run test:e2e` runs the Playwright tests in `tests/e2e/`. It migrates a temporary SQLite directory, builds, and serves on port 5173.
- `npm run test:install` runs the installation smoke test that CI also runs on Windows.
- `npm run lint` checks ESLint; `npm run typecheck` generates route types and checks TypeScript.
- `npm run db:generate` creates migration files after schema changes; `npm run db:migrate` applies them and runs the foreign-key check (`npm run db:check`).
- `npm run db:seed:demo` loads demo data: monthly and daily plans for the current month and weekday actuals up to yesterday. It is idempotent and refuses to run in production. Accounts are `admin@example.com` and `member@example.com`, both with password `password123`.

## Coding Style & Naming Conventions

Use TypeScript/TSX with two-space indentation. Prettier enforces semicolons, double quotes, and trailing commas. The repository is fully formatted and CI runs `npx prettier --check .`, so run `npx prettier --write` on changed files before committing. Formatting-only commits are listed in `.git-blame-ignore-revs`. `.prettierignore` excludes generated Drizzle metadata, `.remember/`, and the OpenSpec archive. ESLint includes TypeScript and React Hooks rules. Use kebab-case filenames, PascalCase components, and camelCase functions/variables. Follow dotted and dynamic route naming, such as `reports.project-financials.tsx` and `projects.$id.tsx`. Prefer the `~/*` application import alias.

## Testing Guidelines

Write Vitest files as `*.test.ts` or `*.test.tsx` under the matching `tests/` area. The default environment is jsdom. Route tests call loaders and actions directly under `// @vitest-environment node`, using `tests/routes/helpers.ts`; `setupAndLogin` migrates a temporary `KOSU_DATA_DIR` and returns a session cookie. `tests/specs/` asserts on OpenSpec text, so check it when editing those specs. Use behavior-focused names and cover authorization, validation, persistence, and route outcomes. There is no enforced coverage threshold; meaningful regression coverage is expected. Run tests, typechecking, and linting before committing.

## OpenSpec

Record requirement changes as a change under `openspec/changes/<name>/`: `proposal.md`, `tasks.md`, and delta specs using `## ADDED`, `## MODIFIED`, or `## REMOVED Requirements`. Validate it with `openspec validate <name> --strict`, then merge it into the main specs with `openspec archive <name> --yes`. Use a change even when only syncing specs to behavior that is already implemented, so the history stays in `archive/`. Do not edit archived changes. `openspec validate --all --strict` must pass, and it rejects requirement text longer than 500 characters.

## Commit & Pull Request Guidelines

This is the owner's project. Apply completed changes directly to `main`; do not create a pull request unless the user explicitly requests one.

Recent commits use Conventional Commit prefixes with concise Japanese summaries, for example `feat: v0.6の案件財務を追加`, plus `fix:`, `docs:`, and `chore:`. Keep each commit focused. If a pull request is requested, explain the use case, affected workflow, authorization impact, reproduction steps, and expected versus actual behavior. Link related issues or OpenSpec changes, include screenshots for UI changes, and call out migrations or configuration changes.

## Releases

Release when a coherent piece of work is complete, not after every commit. Prepare the version bump (`package.json` and `package-lock.json`), `docs/releases/vX.Y.Z.md`, the README version line and history, and the `docs/release-checklist.md` candidate entry in the final main-branch commit, then let CI validate that commit. Once CI is green, use the repository's manual `Release` GitHub Actions workflow with a `vMAJOR.MINOR.PATCH` input. The workflow verifies the latest main commit, package version, CI result, and tag availability before creating the tag and GitHub Release. Do not repeat local tests, Docker checks, or browser validation when the same candidate commit already has valid successful evidence.

## Security & Configuration

Copy settings from `.env.example`; never commit secrets or local SQLite data. Production requires a `KOSU_SESSION_SECRET` of at least 32 characters. Treat `data/` as persistent state and consult `docs/release-checklist.md` before release or Docker deployment.
