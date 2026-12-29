# Release Checklist

Use this checklist for each release candidate. Record the version and commit, and mark an item complete only after running it against that candidate.

After the candidate commit passes GitHub Actions, publish it with the manual `Release` workflow in GitHub Actions. The workflow creates the annotated tag and GitHub Release from the latest main commit. Do not rerun checks that already succeeded for the unchanged candidate; use this checklist to identify only missing evidence.

Before the final candidate commit, add a curated Japanese release summary at `docs/releases/vMAJOR.MINOR.PATCH.md`. The `Release` workflow requires this file and prepends it to GitHub's automatically generated change history.

## Candidate

- Version: v0.20.1
- Commit: the main-branch commit containing this version and `docs/releases/v0.20.1.md`; exact SHA is recorded in GitHub Actions and the release tag.
- Verification date: 2026-12-29
- Verifier: Claude Code (local evidence below; final candidate CI is the publication gate).

## Automated Quality Gates

- [ ] `npm ci` succeeds from the committed lockfile on Node.js 26.
- [ ] `npm test` passes.
- [ ] `npm run typecheck` passes.
- [ ] `npm run lint` passes.
- [ ] `npm run build` passes.
- [ ] `npm run test:e2e` discovers and passes the Playwright browser smoke.
- [ ] The GitHub Actions quality and browser-smoke jobs pass for the candidate commit.

## Database And Container Smoke

- [ ] `npm run db:migrate` succeeds against a fresh SQLite data directory.
- [ ] Existing data upgrades without unexpected loss; review the migrations included since the previous release.
- [ ] Assignment migration keeps the newest active member/project row, marks older duplicates removed, preserves every row, and enforces one active assignment per pair.
- [ ] Cleared daily work logs can be re-entered through monthly, daily, weekly, unified, and planned-to-actual paths without restoring deleted allocations.
- [ ] Active legacy `period_locks` rows migrate to `in_review`; unlocked rows remain open and the legacy table remains present.
- [ ] Existing in-review and approved months backfill system-marked submissions for the shared required-member set; open months remain draft.
- [ ] The monthly-submission integrity migration preserves valid draft, submitted, invalidated, and legacy rows with actor/timestamp metadata, and rejects malformed status or `YYYY-MM` values without a partial migration.
- [ ] Member submission, administrator proxy submission (including inactive members with evidence), zero-hour submission, and actionable balance errors work.
- [ ] Successful actual-effort writes invalidate only affected submitted member/months; failed, skipped, plan-only, capacity-only, and financial-only writes preserve submission state.
- [ ] Review start and approval both reject missing submissions using a fresh transactional check; reopen preserves submissions until actual effort changes.
- [ ] Monthly close review, blocker display, explicit cost correction, approval snapshot, and reason-required reopen work against upgraded data.
- [ ] In-review and approved months reject member and administrator writes through work logs, allocations, plans, capacities, copy-to-actual, and CSV imports.
- [ ] CSV templates and exports include optional project `effortBudgetHours`; an older project header preserves an existing budget when the column is absent.
- [ ] CSV commit revalidates member/project/assignment/month state atomically and imports zero rows when any row is invalid.
- [ ] Approved project financial views remain unchanged after project baseline, member-rate, archive-state, and future-actual edits.
- [ ] `docker compose up --build -d` starts with a unique 32+ character `KOSU_SESSION_SECRET`.
- [ ] The container serves the setup screen for fresh data or the login screen for initialized data.
- [ ] Setup/login and dashboard access work through the container.
- [ ] Restarting the container with the same volume preserves workspace and login state.
- [ ] The container makes an automatic backup in the volume, and that backup restores with the documented command.
- [ ] Backup and restore guidance has been reviewed against the current data layout.

- [ ] Effort migration maps old open/in-review/approved to open/in-review/confirmed, preserving actors, timestamps, cost states, history, financial snapshots and foreign keys.
- [ ] A month with no monetary data can be submitted, reviewed and effort-confirmed; financial reports still show unapproved cost.
- [ ] Effort-only protection rejects ordinary writes and imports atomically; dedicated missing-rate correction preserves hours, submissions, planning confirmation and effort confirmation.
- [ ] Correction verifies both the selected and source month cost states; cost review/approval additionally require confirmed effort.
- [ ] Desktop and mobile monthly closing show effort first and optional cost in a collapsed section.

## Installation Onboarding

- [ ] The released tag includes `docs/install/agent.md`, Windows batch entries, and the shared preparation/startup scripts; package version and the selected release tag agree.
- [ ] The README public-URL prompt can acquire that stable tag using Git and, separately, a ZIP without requiring Git.
- [ ] The local-folder prompt preserves the acquired version, configuration, secret, and data without re-cloning.
- [ ] Windows x64 installation smoke passes through the public batch entries on the candidate, including a path with spaces and Japanese characters, localhost setup/login, repeat preparation, restart, and backup/restore.
- [ ] Missing Node.js, invalid configuration, occupied ports, and startup failures produce actionable errors rather than a ready report.
- [ ] Docker guidance runs on an isolated Compose project and identifies the actual volume rather than assuming a fixed name.
- [ ] Prompts explain missing guide files on older releases, environment restrictions, and a handoff when the agent cannot maintain a process.
- [ ] Installation diagnostics contain no `.env`, session secrets, runtime database, or backup data.
- [ ] Record acquisition checks against an unpublished candidate separately from stable-release checks; do not advertise the current stable tag as containing unpublished installers.

## Security And Dependency Review

- [ ] `npm audit --omit=dev` has been reviewed for production dependency vulnerabilities.
- [ ] Full `npm audit` findings have been reviewed separately for development-toolchain exposure.
- [ ] No forced incompatible audit fix or dependency downgrade has been applied without migration testing.
- [ ] Production startup fails clearly when `KOSU_SESSION_SECRET` is missing or shorter than 32 characters.
- [ ] Sign-in and saving work through a TLS-terminating proxy with `KOSU_PUBLIC_URL`, and other origins are rejected (covered by the browser smoke). Recheck after every React Router update.
- [ ] Data sent to non-administrators contains no cost rates or password hashes (covered by `tests/routes/member-cost-visibility.test.ts`; add new member-facing loaders to it).

## Scope, Documentation, And Rollback

- [ ] README, user guide, OpenSpec main specs, and application version describe the same supported scope.
- [ ] Supported reports are limited to effort, monthly and daily planned-versus-actual, and administrator-only project financial review.
- [ ] Full resource planning, accounting, invoicing, payroll, expenses, procurement, and multi-instance operation remain clearly out of scope.
- [ ] Monthly-close release notes state that snapshots cover direct labor cost only and exclude external, subcontractor, expense, and indirect costs.
- [ ] Do not roll back only the app after effort-state migration: older code ignores effort-only protection. Stop the app, separately save post-migration input, and restore the pre-migration database with its matching old app. Communicate the data period lost by restoring.
- [ ] Rollback notes state that assignment rows normalized to removed history are not automatically reactivated by older application code.
- [ ] Rollback notes state that older application code ignores `monthly_effort_submissions` but does not enforce submission gates or automatic invalidation, and that database migrations are forward-only.
- [ ] Release notes identify new migrations, configuration changes, accepted risks, and rollback limits.
- [ ] `docs/releases/vMAJOR.MINOR.PATCH.md` provides a user-facing summary, upgrade steps, supported scope, and verification evidence for this version.

## Current Dependency Review

- 2026-12-22: Playwright 1.66.1, Vite 8.4.5, `@vitejs/plugin-react` 6.4.0, `lucide-react` 1.95.0 and `typescript-eslint` 8.77.0 were updated within their ranges; `package.json` no longer uses `latest`. Full `npm audit` reports 0 vulnerabilities. TypeScript 7 stays blocked (`typescript-eslint` 8.77.0 still requires `<6.1.0`), and `better-sqlite3` stays on 12.11.1.
- 2026-12-20: The required runtime is now Node.js 26.x (`engines` `^26.0.0`; the Windows installer accepts only major 26). The upper bound follows `better-sqlite3` 12.11.1, whose `engines` lists Node.js up to 26.x; on later majors without a prebuilt binding npm falls back to `node-gyp` and needs Visual Studio on Windows. Revisit when a `better-sqlite3` release supports the next LTS (Node.js 28). TypeScript 7.1.2 remains blocked by `typescript-eslint` 8.76.0 (`<6.1.0`), and `better-sqlite3` 13.2.0 still has no install script while shipping `binding.gyp`, so npm's implicit `node-gyp rebuild` applies on npm 10 and 11 alike.
- 2026-12-19: Node.js 26 (Active LTS until 2027-10-20, end of life 2029-04-30) became the recommended baseline; Node.js 22 reaches end of life on 2027-04-30. The supported minimum remains 22.22. CI runs Quality gate and Browser smoke on Node.js 26 and Windows installation smoke on both 26 and 22.22.0. The Dockerfile uses `node:26-slim` (Node.js 26.15.1 / npm 11.21.3); a local Colima build loaded `better-sqlite3`, applied migrations on a fresh volume, passed the foreign-key check, showed the setup screen, and stayed healthy after a container restart.
- 2026-12-18: npm 12 (bundled with Node.js 26) blocks dependency install scripts not covered by `allowScripts`, which left `better-sqlite3` without its native binding. `package.json` now approves `better-sqlite3@12.11.1` (pinned) and denies `esbuild` and `fsevents`, whose scripts are not needed for build or tests. When updating `better-sqlite3`, re-run `npm install-scripts approve better-sqlite3` so the pinned entry matches. npm 10 (Node.js 22) ignores the field. On local Node.js 26.15 / npm 12.2.3, tests, typecheck, lint, build, fresh-database migration, Chromium E2E and installation smoke passed.
- 2026-12-17: Full `npm audit` reported 30 advisories (3 critical, 10 high, 17 moderate), including production advisories in `react-router` 8.3.0 and Express transitive dependencies (`proxy-addr`, `body-parser`, `compression`, `qs`, `semver`). React Router was updated to `8.5.5`, development tooling to Vite 8.4.4, Vitest 5.1.2, jsdom 31.3.0 and current ESLint/typescript-eslint, and the lockfile was regenerated. An `overrides` entry replaces `esbuild` under `@esbuild-kit/core-utils` (via `drizzle-kit`) with `^0.28.2`; fresh-database `db:migrate` and the foreign-key check pass with it. Full and production audits both report 0 vulnerabilities.
- 2026-12-17: `better-sqlite3` 13.2.0 was tried and reverted to `12.11.1`. Version 13 bundles prebuilds, but npm 10 still runs an implicit `node-gyp rebuild` that requires Visual Studio on Windows, breaking the compiler-free Windows installation. TypeScript stays on 6.x because `typescript-eslint` 8.76 requires `<6.1.0`.
- 2026-12-17: jsdom 31 requires Node.js `^22.22.2`; the CI quality job runs Node.js 22.22.2, while installation and browser smoke keep the 22.22.0 runtime minimum. Installing on 22.22.0–22.22.1 prints a development-only `EBADENGINE` warning.
- 2026-10-05: Production audit of the committed lockfile reports 0 vulnerabilities after updating morgan to 1.12.1. The full lockfile audit retains only the four accepted moderate Drizzle development-toolchain advisories after compatible updates to brace-expansion 5.0.12 and undici 7.30.0. The final candidate CI verifies installation and regression behavior with these updates.
- 2026-07-24: `npm audit --omit=dev --json` reported 0 production vulnerabilities.
- 2026-07-24: Full `npm audit --json` reported 4 moderate development-toolchain advisories through `drizzle-kit@0.31.10` → `@esbuild-kit/*` → `esbuild@0.18.20`.
- npm currently proposes `drizzle-kit@0.18.1` as the automatic fix, which is an incompatible downgrade. Do not apply `npm audit fix --force`; revisit when a compatible dependency path removes the deprecated loader.
- 2026-07-26: React Router was pinned to `8.3.0` to resolve the production RSC-mode advisory, and `better-sqlite3` was pinned to `12.11.1` for compatibility with the `node:22-slim` container runtime.
- 2026-07-26: `npm audit --omit=dev` again reported 0 production vulnerabilities. The full audit still reports only the four moderate Drizzle development-toolchain advisories above.
- 2026-09-08: `qs` was updated from `6.15.3` to `6.16.0`, restoring `npm audit --omit=dev` to 0 production vulnerabilities after the CI quality gate detected two moderate denial-of-service advisories.
- 2026-09-08: `brace-expansion` and `nanoid` were updated within their existing dependency ranges to remove two high-severity development-toolchain advisories. The full audit still reports only the four accepted moderate Drizzle development-toolchain advisories above.
- 2026-09-10: `morgan` was updated from `1.11.0` to `1.12.0` after the v0.9.0 CI quality gate detected the Unicode line-separator log-forging advisory. `vitest` was pinned to the compatible patched `4.1.11` release for its development-only redirect-mock path traversal advisory. Production audit is again 0, and the full audit reports only the four accepted moderate Drizzle development-toolchain advisories above.

## Verification Record

### 2026-12-29 — v0.20.1 candidate

- OpenSpec change `2026-12-29-fix-https-proxy-and-sign-in-protection`. No migration; adds the optional setting `KOSU_PUBLIC_URL`, and the server build is now loaded through `scripts/serve-build.mjs`.
- HTTPS proxy: React Router 8.3.1 and later compare the full origin, so every POST behind a TLS-terminating proxy returned 400 since v0.11.1 (React Router 8.5.5). Reproduced on v0.20.0 with Chromium through a local TLS proxy; the browser smoke now covers sign-in, saving, sign-out and a rejected foreign origin through such a proxy.
- Login throttling counts attempts per email address before the password check. On v0.20.0, 13 attempts with changing `X-Forwarded-For` values were never throttled, and without the header ten failures blocked every member. Accepted risk: someone who knows an address can block its sign-in for up to 15 minutes.
- Cost rates: `/work-logs/:date` sent the member's own stored hourly rate to non-administrators since the first public release. A new test checks the data of all 14 member-facing loaders and fails on the old query for that screen only.
- Local (Node.js 26.15.1): 73 files / 529 tests, typecheck, lint, Prettier, production build, Chromium E2E and the macOS installation smoke passed; full `npm audit` reports 0. All 16 main specs pass `openspec validate --all --strict`.
- Container (isolated Colima profile, removed afterwards): setup and sign-in with the public origin passed, a foreign origin was rejected, the public origin was rejected when the setting was empty, and an invalid value stopped startup before migration. Real Caddy or nginx was not used.
- The final version/documentation commit must pass Quality gate, Browser smoke and Windows installation smoke before the manual Release workflow publishes v0.20.1.

### 2026-12-29 — v0.20.0 candidate

- Weekly entry draft (OpenSpec change `2026-12-29-add-weekly-entry-draft`): copies hours by weekday from the nearest earlier usable week, only into dates up to today without saved or entered allocations; notes are not copied and nothing is saved until the user saves the week.
- Name suggestions (OpenSpec change `2026-12-29-suggest-department-and-client-names`): department and client suggestions on administrator forms, a department choice in the effort report, whitespace trimming in CSV import, and an administrator check when opening the member creation screen.
- Fixes: deleting a monthly capacity was handled as a save, and Enter on daily entry replaced typed values with the plan draft. The capacity fix was confirmed by running the same steps against production builds from before and after the change.
- No migration, schema or setting change since v0.19.0. Installation scripts and Docker files are unchanged, so the local installation smoke and container checks were not repeated.
- Local (Node.js 26.x): 72 files / 502 tests, typecheck, lint, production build and Chromium E2E passed; weekly entry, member creation and the effort report were checked at 1280px and 390px. All 16 main specs pass `openspec validate --all --strict`.
- Commit `7cdebad` passed Quality gate, Browser smoke and Windows installation smoke. The final version/documentation commit must pass all three before the manual Release workflow publishes v0.20.0.

### 2026-12-27 — v0.19.0 candidate

- Automatic daily backup (OpenSpec change `2026-12-27-add-automatic-daily-backup`): the process that starts the server makes one verified backup per workspace date, keeps the 14 most recent and the last of each of 12 months, and deletes only its own automatic backups. Settings shows the status; administrators get a dashboard warning after 48 hours without a success.
- No migration or schema change since v0.18.0. Two optional settings: `KOSU_AUTO_BACKUP` and `KOSU_AUTO_BACKUP_DIR`. The Docker start command changed to `scripts/install/container.mjs`.
- Local (Node.js 26.x): 72 files / 483 tests, typecheck, lint, production build, Chromium E2E and installation smoke (including restore and login from an automatic backup) passed; the settings and dashboard notices were checked at 1280px and 390px. All 16 main specs pass `openspec validate --all --strict`.
- Docker, on a temporary isolated VM and Compose project: setup, stop and restart, automatic backup, container recreation with the same volume, administrator password recovery, manual backup, restore from an automatic backup, a missing and then restored backup drive, and `KOSU_AUTO_BACKUP=off` passed with the documented commands.
- Commit `c4e39c7` passed Quality gate, Browser smoke and Windows installation smoke. The final version/documentation commit must pass all three before the manual Release workflow publishes v0.19.0.

### 2026-12-23 — v0.18.0 candidate

- Member start date and administrator password recovery (OpenSpec change `2026-12-23-add-member-start-date-and-admin-recovery`): required submitters, missing weekdays and today's missing members use the start date, or the registration date in the workspace time zone; dates that would newly require a protected month are rejected. The recovery command only accepts active administrators, stores only the hash, and ends their sessions.
- Earlier-unapproved-month cost warning, archive guidance and backup schedule guidance (OpenSpec change `2026-12-23-guide-cost-order-archiving-and-backups`), all non-blocking.
- Migration `0011_member_start_date` adds one nullable column to `members`. On a copy of demo data all existing rows were unchanged and the foreign-key check passed. v0.17.0 code ran its dashboard, member update and member creation against the migrated copy and kept stored start dates; it ignores them when deciding required submitters, as documented in the release notes. No configuration change.
- Local (Node.js 26.x): 69 files / 457 tests, typecheck, lint, production build, Chromium E2E and installation smoke (including password recovery) passed; new controls and notices were checked in a browser at 1280px and 390px. All 16 main specs pass `openspec validate --all --strict`. The Docker form of the recovery procedure was not run in a container.
- Commit `f3a26a4` passed Quality gate, Browser smoke and Windows installation smoke. The final version/documentation commit must pass all three before the manual Release workflow publishes v0.18.0.

### 2026-12-23 — v0.17.0 candidate

- Administrator return of submitted monthly effort (OpenSpec change `2026-12-23-return-monthly-submission`): required reason, open months only, saved effort unchanged, non-administrators rejected with 403 and protected months with 423. The owner sees the month and reason on the dashboard until resubmission; no other member receives it.
- Dashboard list of members without an entry today and recorded times in the workspace time zone (OpenSpec change `2026-12-23-show-missing-members-and-local-times`).
- Migration `0010_return_reason` adds one nullable column to `monthly_effort_submissions`. On a copy of demo data all existing rows were unchanged and the foreign-key check passed. v0.16.0 code ran its dashboard, invalidation and submission services against the migrated copy; it leaves an earlier return reason in place, as documented in the release notes. No configuration change.
- Local (Node.js 26.x): 69 files / 449 tests, typecheck, lint, production build and Chromium E2E passed; the return-to-resubmission flow was operated in a browser, with changed screens checked at 1280px and 390px. All 16 main specs pass `openspec validate --all --strict`.
- Commit `9f544e8` passed Quality gate, Browser smoke and Windows installation smoke. The final version/documentation commit must pass all three before the manual Release workflow publishes v0.17.0.

### 2026-12-22 — v0.16.0 candidate

- Month-end closing (OpenSpec change `2026-12-22-close-month-end-gaps`): previous-month reminder on the dashboard, missing weekdays on the submission and closing screens (non-blocking), planned-to-actual copy limited to the workspace's current date, future months rejected for submission and closing, and acknowledgement required to start review before the current month's last day. Non-administrators receive only their own previous-month status.
- Behavior-preserving cleanup: unused code and the `cookie` dependency removed, shared authorization/month/form helpers, and the daily entry and dashboard modules split; 38 rendered responses matched before and after the split. Three daily-entry operations without a control were removed (OpenSpec change `2026-12-22-remove-unused-daily-entry-operations`). Project types are shown in Japanese on three screens.
- No database migration or configuration change since v0.15.0; app-only rollback to v0.15.0 with the same data is possible.
- Local (Node.js 26.15.1): 69 files / 440 tests, typecheck, lint, production build and Chromium E2E passed; changed screens were checked with demo data at 1280px and 390px. All 16 main specs pass `openspec validate --all --strict`.
- Commit `b8b91e5` passed Quality gate, Browser smoke and Windows installation smoke. The final version/documentation commit must pass all three before the manual Release workflow publishes v0.16.0.

### 2026-12-22 — v0.15.0 candidate

- Adds the read-only `/reports/daily-planned-vs-actual` report (OpenSpec change `2026-12-22-add-daily-planned-vs-actual-report`, 8 added `reports` requirements). Non-administrators are restricted to their own data; the loader returns no financial values. The monthly planned-versus-actual calculation is unchanged and gains only a link. The demo seed adds daily plans and stays idempotent.
- No database migration or configuration change since v0.14.1; app-only rollback to v0.14.1 with the same data is possible.
- Local (Node.js 26.15.1): 69 files / 440 tests, typecheck, lint, production build and Chromium E2E passed; the report was checked with demo data at 1280px and 390px. All 16 main specs pass `openspec validate --all --strict`.
- Commit `3978b25` passed Quality gate, Browser smoke and Windows installation smoke. A behavior-preserving cleanup of the comparison service followed; the final version/documentation commit must pass all three before the manual Release workflow publishes v0.15.0.

### 2026-12-20 — v0.14.1 candidate

- Bug fix: the dashboard compared Drizzle `.get()` results (which return `undefined` when no row exists) with `null`, so today's entry status was always true. The member/admin "today" card showed 完了 without input, and the administrator team input count included members without entries. A regression test covers before/after creating today's work log and fails on the previous code.
- Also includes the expanded demo seed (current-month plans and weekday actuals up to yesterday, idempotent), README screenshots in `docs/images/`, user/installation guide corrections for the setup flow, the removal of the unbuilt command-menu requirement from `ui-ux`, Prettier formatting of main specs, and `.prettierignore`. No database migration, configuration or authorization change since v0.14.0; app-only rollback to v0.14.0 is possible.
- Local (Node.js 26.15.1): 67 files / 418 tests, typecheck, lint and Chromium E2E passed. All 16 main specs pass `openspec validate --all --strict`.
- Commit `000a99c` passed Quality gate, Browser smoke and Windows installation smoke. The final version/documentation commit must pass all three before the manual Release workflow publishes v0.14.1.

### 2026-12-20 — v0.14.0 candidate

- App-wide visual redesign: Tailwind's slate/indigo/sky/emerald/amber/red/rose palettes, radii and small shadows are overridden in `app/styles/app.css`, the app font is BIZ UDPGothic (replacing Inter via the same Google Fonts mechanism), and shared parts (AppShell, Card, DataTable, Badge, StatusMessage, EmptyState, Button) and the dashboard were restyled. Navigation section labels are now Japanese. Month-close badges: open is neutral, in review is warning, confirmed/approved is success. The root ErrorBoundary uses the entry layout, and the 404 heading is now `ページが見つかりません` (E2E updated). No database migration, configuration or authorization change since v0.13.0; app-only rollback to v0.13.0 is possible.
- Local (Node.js 26.15.1): 67 files / 417 tests, typecheck, lint, production build and Chromium E2E passed. One local unit-test run timed out (110 tests) while the machine load average was above 400 from Spotlight indexing; the rerun after load dropped passed all 417.
- Production-build screenshots with demo data at 1280px covered 25 administrator screens, 2 member screens, the entry screens and the error page; key screens were also checked at 390px. Computed contrast: secondary text ≥5.5:1, badge and button text ≥5:1, form-control borders ~3:1 against white.
- Implementation commit `5174693` passed Quality gate, Browser smoke and Windows installation smoke. The final version/documentation commit must pass all three before the manual Release workflow publishes v0.14.0.

### 2026-12-20 — v0.13.0 candidate

- Runtime requirement change only: Node.js 26.x is required; no application behavior, database migration, or configuration change since v0.12.0. App-only rollback to v0.12.0 (Node.js 22.22 or newer) with the same data is possible.
- CI now runs one Windows installation smoke on `.node-version` (26); the 22.22.0 job was removed. The smoke still checks the missing-Node.js message, now `Node.js 26系`.
- Local (Node.js 26.15.1): 67 files / 417 tests (including the version check rejecting 18, 22, 24, 25, 27, and a 26 prerelease), typecheck, and lint passed. Exactly Node.js 26.0.0 is not exercised; CI uses the latest 26.x.
- The Dockerfile is unchanged since the 2026-12-19 `node:26-slim` verification.
- The final version/documentation commit must pass Quality gate, Browser smoke, and Windows installation smoke before the manual Release workflow publishes v0.13.0.

### 2026-12-20 — v0.12.0 candidate

- Redesigns the landing, login, and initial setup screens (shared `EntryLayout`, `app/styles/landing.css`); the landing page now offers only setup before setup and only login afterwards. Authenticated application screens are unchanged. Login/setup form field names, labels, and button names are unchanged, so the E2E flow and installation smoke selectors still apply.
- The entry screens load BIZ UDGothic/BIZ UDPGothic from Google Fonts, the same external-font pattern the app already uses for Inter; without network access they fall back to OS Japanese fonts.
- Includes the Node.js 26 recommended baseline, `.node-version`, npm 12 `allowScripts`, and the ESLint `.remember/` exclusion committed after v0.11.1. No database migration or configuration change since v0.11.1; app-only rollback to v0.11.1 with the same data is possible (rebuild the v0.11.1 Docker image).
- Local (Node.js 26.15 / npm 11.21.3 via mise): 67 files / 415 tests, typecheck, lint, production build, and Chromium E2E passed. Production-build screenshots at 1280×900 and 390×844 covered the landing page before and after setup, login including the failed-login alert and focus ring, and initial setup.
- Docker evidence is the 2026-12-19 `node:26-slim` Colima run recorded above; the Dockerfile has not changed since.
- Landing redesign commit `c301b53` passed Quality gate, Browser smoke, and Windows installation smoke on Node.js 26 and 22.22.0 in CI. The final version/documentation commit must pass all four jobs before the manual Release workflow publishes v0.12.0.

### 2026-12-18 — v0.11.1 candidate

- Dependency security update only: no application behavior, database migration, or configuration change since v0.11.0. App-only rollback to v0.11.0 with the same data is possible but reintroduces the resolved advisories.
- Local (Node.js 26.15, `better-sqlite3` 13 during the trial): 66 files / 410 tests, typecheck, lint, production build, Chromium E2E, fresh-database migration with foreign-key check, and installation smoke passed. After reverting to `better-sqlite3` 12.11.1, local npm 12.2.3 blocks its install script, so the final dependency set was verified in CI rather than locally.
- Commit `01e512f` passed Quality gate, Browser smoke and Windows installation smoke in CI. The Windows smoke needed test-harness fixes for the 2026-12 runner image: Windows PowerShell 5.1 `Expand-Archive` fails with an `ExtractToDirectory` overload error (now retried with `pwsh`), and Vite/React Router fail to build from the 8.3 short temp path `RUNNER~1` (the smoke base directory is now resolved with `realpathSync.native`).
- The Docker image was not rebuilt or started for this candidate (Docker daemon unavailable). `docs/install/agent.md` still documents `Expand-Archive`; it is expected to work on ordinary Windows installations, but was not re-verified after the runner image change.
- The final version/documentation commit must pass all three CI jobs before the manual Release workflow publishes v0.11.1.

### 2026-10-05 — v0.11.0 candidate

- Includes Windows installation/startup, manual and agent onboarding, consistent backup/restore, and master/report history improvements. No new database migrations since v0.10.0; existing CSV columns, order and code values are retained.
- Main implementation commit `98f1f648c6f447ba5abe4d33b799e50b4472945d` passed all three CI jobs in [run 37310638021](https://github.com/xkazuchika/kosu/actions/runs/37310638021). Earlier implementation evidence: 66 files / 410 tests, typecheck, lint, production build and Chromium E2E.
- Windows x64 / Node.js 22.22.0 smoke verifies public batch entries in Japanese/space-containing paths, fresh setup/login, repeat preparation preserving configuration, restart/login, consistent backup and new-directory restore/login, occupied port rejection, invalid configuration and missing Node.js. Diagnostic artifacts exclude configuration files, secrets and database/backup data.
- Isolated Compose source build, health, setup/login, persistence after stop/start, host backup extraction, restore into a new data directory and restored login succeeded. The test project and volume were removed after validation. Colima bind mounts must use a shared host directory; the guide explains how to diagnose an empty backup mount.
- Installation self-hosting requirements are synced and the 19/19-task change is archived at `openspec/changes/archive/2026-10-05-simplify-installation-and-agent-onboarding/`. All 16 formal specifications pass strict validation.
- The final version/documentation/lockfile commit must pass Quality gate, Browser smoke and Windows installation smoke before the manual Release workflow publishes v0.11.0. Prior implementation checks are reused where code is unchanged; final CI validates the changed development dependency lockfile. Template checkboxes above remain evidence prompts, not a claim that every historical migration scenario was rerun for this candidate.
- After publication, verify the latest stable release resolves to v0.11.0, Git clone and source ZIP contain the guides and public entries, and the acquired ZIP can prepare/start an isolated application. Keep unpublished-candidate acquisition rehearsals distinct from public-release verification.
- Windows ARM, actual console Ctrl+C, Safari/Firefox, offline installation, and product-specific agent process persistence are unverified. New installer configuration is local-only by default; team sharing requires HTTPS. Application/database backup version pairing and earlier effort-state rollback protections still apply.

### 2026-09-15 — v0.10.0 candidate

- Includes monthly allocation overview and independent effort/cost closing; implementation evidence is recorded below. No application code changed after the successful 373-test and production browser-smoke runs.
- All 16 main OpenSpec specifications pass strict validation; both completed changes have been synced and archived.
- Dependency review: production audit reports 0 vulnerabilities; full audit retains the four previously accepted moderate development-toolchain advisories, with no high or critical findings. No forced downgrade was applied.
- Migrations `0008_monthly_plan_reviews.sql` and `0009_sleepy_sabra.sql` are covered by fresh/legacy database tests and foreign-key validation. A new Docker-volume restore rehearsal was not performed for this candidate.
- The final version/documentation commit must pass both CI jobs before the manual Release workflow publishes v0.10.0. CI results and the immutable target SHA are recorded by GitHub Actions; unchecked template items above must not be interpreted as completed evidence.
- App-only rollback is not safe after the effort-state migration. Restore a pre-migration backup with the matching old app after stopping writes and preserving post-migration input.

### 2026-09-15 — effort and cost closing separation (local implementation)

- `npm test`: 63 files / 373 tests passed, including legacy migration preservation, authorization, atomic rollback, effort-only write protection and financial privacy.
- `npm run typecheck`, `npm run lint`, `git diff --check`, and `openspec validate --all --strict` passed (17 specs/changes).
- `npm run test:e2e` passed the Chromium smoke, including fresh migration, foreign-key check and production build/start against an isolated temporary database.
- Verified: no monetary data → submission → effort review/confirmation without expanding cost → disabled ordinary editing → explicit missing-rate correction → cost review/approval → reason-required reopen retaining submission.
- UI checks passed at 1280×720 and 390×844: correct page identity, meaningful content, no framework overlay or application console errors, no mobile horizontal overflow, and expected control/state changes.
- Browser plugin selection failed with `No browser is available`; the planned repository Playwright workflow was used. Screenshots are outside the repository in the OS temporary directory: `kosu-effort-close-desktop.png` and `kosu-effort-close-mobile.png`.
- No production data migration, push, release or deployment performed. Safari/Firefox and production-volume restore were not exercised in this implementation run.

### 2026-07-24 — v0.6 stabilization working tree

- Candidate state: pushed `main` commit; GitHub Actions completed successfully for the candidate.
- `npm test` passed 38 files and 166 tests; typecheck, ESLint, and the production build passed.
- Playwright discovered and passed 1 Chromium smoke covering setup, logout/login, dashboard access, the supported planned-versus-actual report, browser console health, and the removed preview URL.
- Strict OpenSpec validation passed all 13 current specs and changes.
- A clean Compose build completed `npm ci`, the production build, and SQLite migrations. Setup redirected to the dashboard, and `/setup` continued redirecting to `/login` after a container restart with the same volume.
- The disposable validation container, network, and volume were removed after the persistence check.
- GitHub Actions `CI` workflow completed successfully for the pushed candidate, including quality and browser-smoke jobs.

### 2026-07-27 — v0.7.0 candidate

- OpenSpec reports 21 of 21 tasks complete, and strict validation passes all 13 current specs and changes.
- `npm test` passes 40 files and 178 tests; typecheck, ESLint, the production build, and the production-server Playwright smoke pass.
- A clean Compose build completes `npm ci`, the production build, and migrations. Setup and login succeed, and the initialized workspace remains available after a container restart with the same volume.
- The production dependency audit reports 0 vulnerabilities. Four moderate development-only Drizzle toolchain advisories remain accepted pending a compatible upstream fix.
- GitHub Actions run `30225449957` passed both the Quality gate and Browser smoke jobs for the monthly-close implementation commit.

### 2026-09-08 — v0.8.0 candidate

- OpenSpec strict validation passes all 14 current specs, including project effort control and the expanded daily and weekly entry behavior.
- `npm test` passes 51 files and 294 tests; typecheck, ESLint, the production build, and the production-server Playwright smoke pass.
- GitHub Actions run `34225797681` passes both the Quality gate and Browser smoke jobs for implementation commit `b761f38`.
- A clean Node.js 22 Compose build completes `npm ci`, the production build, fresh SQLite migrations, and the foreign-key integrity check. Setup reaches the dashboard, the health endpoint returns 200, and the workspace and authenticated session remain available after a container restart with the same volume.
- The production dependency audit reports 0 vulnerabilities. The full audit reports only the four accepted moderate development-only Drizzle toolchain advisories; the newly reported `qs`, `brace-expansion`, and `nanoid` advisories are resolved in the committed lockfile.
- Migration `0004_modern_stephen_strange.sql` only adds the nullable project effort-budget column. Existing SQLite data was upgraded without loss, and rollback can preserve the volume because older application code ignores the added column. The WAL-aware backup and restore guidance remains valid for the current data layout.

### 2026-09-10 — v0.9.0 candidate

- Adds member monthly effort submission, administrator proxy submission, automatic invalidation after actual-effort changes, and submission gates before review and approval.
- OpenSpec strict validation passes all 15 current main specifications after syncing and archiving the completed consistency-hardening change.
- `npm test` passes 60 files and 348 tests; typecheck, ESLint, and the production build pass.
- A fresh SQLite database applies migrations through `0007_nasty_drax.sql`, and the post-migration foreign-key integrity check passes.
- Migration `0006_abnormal_gauntlet.sql` creates and backfills monthly effort submissions. Migration `0007_nasty_drax.sql` preserves valid draft, submitted, invalidated, and legacy rows while enforcing supported status and calendar-month values.
- The production dependency audit reports 0 vulnerabilities after updating `morgan` to `1.12.0`; `vitest` is pinned to patched version `4.1.11`, and the full audit contains only the four accepted moderate development-only Drizzle advisories.
- Application rollback remains compatible with valid constrained rows, but database schema rollback is forward-only and requires restoring the pre-migration backup. The first GitHub Actions run passed browser smoke but stopped the quality gate at the newly published `morgan` advisory; validation of the dependency-fix candidate remains pending.
