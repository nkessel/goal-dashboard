# Moving development to another Claude account

**Done Dec 2, 2026.** The new account recreated Run B and Dev loop 2 (same prompts and schedules) and owns Build app feedback (toucan); the old account's loops are off. Every pending review was rebuilt from its branch (with `main` merged in) onto one page, https://claude.ai/artifact/7AcXR4TVfbLpan6hbmiAxa, with the owner's open questions; the plan by wave and model is https://claude.ai/artifact/F1VzNarhCQrdcp5UMjtHQX. The rest of this file is kept for reference.

Written Dec 1, 2026, so a new Claude account (Claude Code, cloud or local) can carry on with no access to the old account's chats, Claude Docs, review pages or routines. Everything the old account knew that wasn't already in the repo is copied under `docs/transfer/`. Nothing here is a secret: keys and tokens live only in Vercel and Supabase.

## 1. Read in this order

1. `CLAUDE.md` → `docs/HANDOFF.md` (the standing rules, how to ship, hard rules). These were already written for "any session, on any account".
2. `docs/WAITING.md`: claims, waiting-on-the-owner items, run notes. Some "Decided, ready to build" entries there are stale (the When panel, small calendar and calendar header shipped Nov 29).
3. `docs/transfer/pending-reviews.md`: every unmerged `review/*` branch, its review page, its codes and what it decides.
4. `docs/PRIORITIES.md`, `docs/RUN-B-HANDOFF.md`, `docs/BUILD-PLAN.md`: what to build next.
5. `docs/transfer/dev-plan-2026-11-22.md`: the owner's dev plan (runs A–H by model, saved ideas), frozen copy.
6. `docs/transfer/feedback-backlog-2026-11-30.md` and `feedback-triage-2026-11-30.csv`: all 582 in-app feedback notes, sorted (250 still to build: 72 fix, 130 design, 48 talk first; 28 built on review branches). Live state is the `journal_entries.plan_status` column (migration 0104).
7. `docs/transfer/routines.md`: the scheduled dev loops' prompts, to recreate.

## 2. Accounts and services the app uses

| Service | What it holds | Where it's referenced |
| --- | --- | --- |
| GitHub `nkessel/goal-dashboard` (public) | Code, docs, branches | Push to `main` = production deploy |
| Vercel | Hosting, env vars, cron `/api/cron/reschedule-reminders` daily 13:00 UTC | `vercel.json` (docs-only pushes don't deploy) |
| Supabase project `xjokponibpzyzbmypgyb` ("Success Team App") | Database, all app data | `supabaseAdmin()` server-only; migrations in `supabase/migrations/` |
| Google Cloud OAuth client | Google sign-in and Calendar access | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Cloudflare Workers AI | The toucan's AI | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` |
| Resend | Email (needs an owned domain) | `RESEND_API_KEY`, `EMAIL_FROM` |
| Claude routines (old account) | Dev loops, in-app "Build now" | `docs/transfer/routines.md`, `FEEDBACK_RUN_URL` |
| Domain tinyquests.win | Not bought yet (purchase was blocked by the registrar's bot check). The owner does NOT own tinyquest.win | `review/own-domain` |

Live app: https://goal-dashboard-kappa.vercel.app

### Environment variables (names only; values are in Vercel, never in the repo)

`APP_TIMEZONE`, `AUTH_SECRET`, `AUTH_REDIRECT_PROXY_URL`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CRON_SECRET`, `EMAIL_FROM`, `FEEDBACK_RUN_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Local dev needs these in `.env.local` (git-ignored); `vercel env pull` fetches them for anyone on the Vercel project. `TZ`, `UI_CHECK_*`, `PERF_NAMES`, `LOGS` are only for scripts and the UI check.

Server-only secrets also live in the database: `app_defaults` rows with keys `secret.*` (e.g. `secret.feedback_run_token`). Never read them into chat or docs.

## 3. What a new account needs (the owner does these)

1. **GitHub:** give the new account's GitHub user write access to `nkessel/goal-dashboard` (repo Settings › Collaborators), or transfer the repo. Then connect GitHub in the new Claude account and install the Claude GitHub App on the repo.
2. **Supabase:** invite the new account's email to the Supabase organization (Organization › Team), then connect the Supabase connector in the new Claude account. Moving the project to another organization is optional and is done in Project settings › General › Transfer project.
3. **Vercel:** invite the new account to the Vercel team (or transfer the project in Project settings › Advanced). Only needed if the new account will manage env vars or deploys; pushes to `main` deploy without Vercel access.
4. **Google Cloud, Cloudflare, Resend:** nothing to move unless their keys change. If ownership moves, add the new owner in each console, then rotate keys and update Vercel.
5. **Routines:** recreate the dev loops from `docs/transfer/routines.md` in the new account, then pause the old ones so two loops don't push at once. For the in-app "Build now", set `FEEDBACK_RUN_URL` in Vercel to the new routine's fire URL and paste the new routine's token on the app's feedback page.
6. **Review pages:** the claude.ai pages are private to the old account. Either share the ones still waiting ("anyone with the link"), or let the new account republish them from their branches.

## 4. First session on the new account

1. `add_repo nkessel/goal-dashboard`; read `CLAUDE.md` and `docs/HANDOFF.md`.
2. Check the Supabase connector: `select count(*) from journal_entries where kind = 'feedback' and plan_status is not null;` (read only).
3. `npm ci`, `npx tsc --noEmit`, `npx eslint`, `NODE_OPTIONS=--max-old-space-size=6144 npx next build --webpack`, and `npm run ui-check` on one flow, to confirm the toolchain.
4. Add a claim line in `docs/WAITING.md` before building, as the routines do.
5. Ask the owner which pending reviews to settle first (`docs/transfer/pending-reviews.md`).

## 5. Keeping this current

This file and `docs/transfer/*` are a snapshot from Dec 1, 2026. Once the new account is running, update `docs/HANDOFF.md` and `docs/WAITING.md` as usual and treat `docs/transfer/` as history.
