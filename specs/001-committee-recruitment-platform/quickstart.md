# Quickstart Validation Guide: Committee Recruitment Platform Rebuild

**Feature**: 001-committee-recruitment-platform | **Date**: 2026-12-17

This guide validates the finished feature end-to-end against the contracts and data model. It
contains setup/run commands and runnable validation scenarios only; implementation details live in
`plan.md`, `data-model.md`, `contracts/`, and `tasks.md`.

## Prerequisites

- Node.js 20.9+ and npm (npm is the only supported package manager).
- A Supabase project with:
  - Postgres connection strings: pooled `DATABASE_URL` (Supavisor port 6543,
    `?pgbouncer=true`) and direct `DIRECT_URL` (port 5432).
  - Auth configured to disable public signups and all email templates/sending; no confirmation or
    verification emails. Email addresses are used only for login and record keeping; the app sends
    no email.
  - Private Storage buckets `avatars`, `application-attachments`, and `rosters` (setup script or
    dashboard; no public bucket policy).
- Vercel-compatible environment for the build gate.

## Environment Variables

Create `.env.local` from documented example variables (never committed):

```dotenv
DATABASE_URL=postgresql://...:6543/postgres?pgbouncer=true
DIRECT_URL=postgresql://...:5432/postgres
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
SUPABASE_SECRET_KEY=<service-role-key>
SEED_ADMIN_NAME="Admin SILK"
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=<strong-password>
```

`SUPABASE_SECRET_KEY` and `DATABASE_URL`/`DIRECT_URL` are server-only; never expose them to client
bundles.

## Setup Commands

```bash
npm install
npm run db:generate
npm run db:migrate       # Prisma Migrate using DIRECT_URL
npm run db:seed          # seeds the single admin from SEED_ADMIN_* env vars + common skill tags; no public admin signup
npm run dev
```

Optional admin forgotten-password recovery (server access required; not a web UI):

```bash
npm run admin:reset-link   # prints a copyable 1-hour single-use /reset-password/<token> link for the single admin
```

Quality gates before PR:

```bash
npm run lint
npm run build
npm run test             # Vitest unit/integration
npm run test:e2e         # Playwright critical flows (test Supabase project configured)
```

Open `http://localhost:3000`; `/` must redirect to `/login`.

## Validation Scenarios

Use distinct test accounts and a clean test database; mark each scenario pass/fail. Acceptance
rules referenced below are authoritative in `spec.md` and `contracts/`.

### 1. Foundation, auth, and language (US4, US20)

1. Visit `/` unauthenticated → redirected to `/login`. Visit a protected route → redirected to `/login`.
2. Login page shows exactly one `Username/Email` field, one password field, "Lupa kata sandi?
   Hubungi admin.", and a link to organization signup. No student registration link/page exists;
   `/register/student` (or similar) returns not found/redirects.
2b. Confirm exactly one admin account exists, created by `npm run db:seed` from `SEED_ADMIN_*` env;
   no route/action can create a second admin. Run `npm run admin:reset-link` (CLI) → copyable
   1-hour single-use admin link works through `/reset-password/<token>`; admin cannot be blocked or
   deleted via UI or forged action; `/admin/users` offers no admin reset link.
3. Submit 5 wrong passwords for the same identifier from the same client IP; 6th attempt shows
   Indonesian wait/throttle message. After lockout window, correct login succeeds and routes by
   role (`/student/dashboard`, `/organizer`, `/admin`).
4. Login with identifier containing spaces/uppercase → normalized and succeeds.
5. Block a test student as admin with reason; on that student's next request, they are signed out
   and see `Akun dinonaktifkan oleh administrator. Alasan: <reason>`; unblock restores login.
6. Change password with wrong current password fails; correct current + valid confirmed new password
   succeeds. Logout ends session; protected pages redirect to login.
7. Inspect all pages and validation messages: primarily Bahasa Indonesia; dates/numbers use
   `id-ID`; status labels Menunggu/Wawancara/Diterima/Ditolak. Confirm no email is sent anywhere;
   email addresses are login/record identifiers only.

### 2. Student sync and first-time access (US1, US2)

1. Login as admin → `/admin/student-sync`. Download CSV template; verify headers
   `nim,name,email,faculty,study_program,entry_year`.
2. Upload CSV with valid new rows, an updated existing NIM, a missing-required-field row, a duplicate
   NIM row, a duplicate email row, and a row conflicting with an org/admin username/email. Expect
   summary counts (created/updated/skipped/failed) and per-row conflict reasons with row numbers;
   valid rows processed despite conflicts; existing student fields untouched except name/faculty/
   program/entry year; absent existing students not deleted/blocked/reset. Sync history shows the
   run paginated 10/page.
3. As admin `/admin/users`, issue a password link for a newly synced student with no password. A
   copyable 1-hour link is displayed; no email is sent. Issue another link → first link now invalid.
4. Open valid link, submit mismatched/weak password → rejected with Indonesian errors. Submit valid
   confirmed password → signed in and landed on `/student/dashboard`; token cannot be reused.
5. Try expired (>60 min), used, and invalidated links → Indonesian "no longer valid, contact admin"
   message, no password change.
6. Try logging in as a synced student before setting a password → fails with message to use admin
   link/contact admin.
7. After login, student changes username and adds email in `/profile`; old username no longer logs
   in, new username and email both log in; NIM remains academic identifier and portfolio lookup by
   NIM/id/username works.

### 3. Organization registration, verification, official status (US3, US15)

1. On `/register/organization`, submit duplicate username/email (case/whitespace variants) → refused
   with Indonesian duplicate messages. Submit valid form → signed in immediately at `/organizer`
   with pending banner; no email verification step exists.
2. While pending, attempt events/vacancies/team/review routes and forged action calls → blocked
   server-side with Indonesian explanation.
3. As admin, approve pending org from dashboard queue/verifications page → status verified and
   verified-at set; organizer features unlock.
4. Reject another pending org → status rejected, verified-at/official cleared, account retained;
   dashboard/verifications/organizations pages all show same semantics. Org edits profile → status
   returns pending; edit rejected changes persist.
5. On `/admin/organizations`, search/filter all orgs by status/name/level, pagination 10/page.
   Grant official to a verified org → official flag; revoke → non-official; attempt to grant official
   to pending/rejected → refused. Reject an official org → loses official.
6. Verified org edits profile → stays verified and preserves official.

### 4. Portfolios, experiences, skills (US5)

1. As student edit `/profile`: change avatar (≤5 MB image accepted; non-image or >5 MB rejected with
   Indonesian error), bio, entry year, username, email; NIM/name/faculty/program read-only.
2. Add/edit/delete experiences (title ≤100, required description); another user's forged action is
   refused.
3. Skill tag input: seeded common tags appear in suggestions from first deployment. Type 1+ char →
   up to 10 non-blacklisted suggestions (seeded tags or tags used by ≥3 distinct users across
   student profiles and vacancy requirements). Add any new non-blacklisted tag → created/attached
   immediately with case/whitespace dedup; re-add is no-op; remove detaches. A new non-seeded tag
   does NOT appear as a suggestion for other users until 3 distinct users use it (including via
   vacancy requirements attached by organizers). Adding a blacklisted tag is refused server-side.
4. View portfolio by account id, username, and NIM as another authenticated user → avatar/initials,
   bio, experiences (10/page), non-blacklisted skill tags, academic info; owner sees edit affordance.
   Organizations/admins have no skills or experiences; blacklisted tags never appear.
5. As admin, blacklist a used tag (e.g., NSFW) → tag removed from all student profiles and vacancy
   requirements, excluded from suggestions, and refused on future use. Unblacklist → available
   again; previously removed links stay removed; a seeded tag reappears as a suggestion immediately.

### 5. Explore, applying, and applications (US6, US7, US19)

1. Seed OPEN and CLOSED vacancies with events/vacancies by official and non-official orgs (and a
   student event). As student on `/student/explore`: only OPEN shown, 10/page with controls; closed
   absent from explore and recommendations.
2. Search text in division/event name (case-insensitive); select multiple skill filters → AND
   results; enable "Hanya resmi" → only official events with filters/recommendation/sorting intact.
3. Verify card content: event, organizer (creator preferred), required skills with owned highlights,
   `matched/required` count, "Direkomendasikan" when ≥50% skills matched and ≥1 required, official
   badge, and "tidak ada skill khusus yang dibutuhkan" for empty required set. Verify order:
   recommended → official → deterministic tie order.
4. Vacancy detail: event date, status, description, required skills, organizer. For CLOSED shows
   "Pendaftaran ditutup". For an event the student organizes, applying is refused with explanation.
5. Apply with multiple valid PDFs ≤10 MB each (including uppercase extension/spoofed MIME attempts):
   valid accepted with original filenames preserved; invalid non-PDF/oversize/zero files rejected
   server-side before any record is saved. Duplicate submission (including concurrent) yields
   "Kamu sudah melamar lowongan ini" and at most one record. Closed/past-event/own-event bypass
   attempts rejected server-side.
6. `/student/applications` lists all applications 10/page with vacancy/event/Indonesian status and
   links; no edit/withdraw.
7. File authorization: applicant, any owning-event organizer, and admin can download attachments and
   whole application (original filenames); unrelated authenticated user gets 403, unauthenticated
   redirects to login, missing record 404. Inspect network/HTML: no public or signed Storage object
   URLs exposed; avatar route requires authentication.

### 6. Student and organizer dashboards (US8, US13)

1. Student dashboard shows total and per-status counts, latest 5 applications, up to 5 OPEN
   recommendations excluding already-applied, ranked matched skill count desc with official winning
   ties, official badges, skills prompt when no skills, up to 5 future interviews soonest first
   (timezone/link-or-text), and up to 5 rejection notes with feedback.
2. Organizer dashboard: pending org banner ("Akun sedang ditinjau admin — kamu belum dapat membuat
   kegiatan"), rejected banner instructions, student treated as verified. Verified/student view
   shows level (when org), verified-since, total events, open vacancies, total applications, funnel
   with "perlu ditinjau" highlighted when pending > 0, own events with role/vacancy/applicant counts
   and past-event marking, up to 5 upcoming interviews, up to 5 collaborators.
3. Confirm upcoming-interview set and order are identical on student and matching event organizer
   dashboard.

### 7. Events, vacancies, teams, review (US9–US12, US17/18 delete paths)

1. As verified org and as student: create event with name/description/date today+ → created with
   creator membership; date before today rejected with Indonesian validation error. Student-created
   events are never official; official org-created events inherit official badge.
2. Events list newest first 10/page with vacancy counts. Event hub shows organizers/vacancies/skills/
   application counts; creator/owner have edit/team/applications entries; manager lacks edit and
   manager edit action refused server-side. Any organizer (and admin) can delete event with
   confirmation; other roles refused; cascade removes vacancies/applications/attachments/skill links/
   organizer links and storage files; audit entry written.
3. Create/edit/delete vacancy as manager: division/description/status/skill tags using the shared
   tag input (seeded/popular suggestions plus any non-blacklisted free-form tag; organizer-attached
   tags count toward the 3-user suggestion threshold); edit replaces skill set wholesale; closed
   vacancy editable/deletable, excluded from explore/recommendations, detail shows closed; deletion
   cascades applications/attachments/files and audits.
4. Team: list 10/page; search ≥2 chars returns ≤5 non-member student/org candidates matched by name/
   NIM; add directly as owner/manager (no duplicate); remove non-creator/self members; creator/self
   removal refused; role switch only owner⇄manager; creator role change refused; manager mutations
   refused.
5. Applications index/per-vacancy lists newest first 10/page. Detail shows applicant snapshot
   (academic or "belum dilengkapi", non-blacklisted skill tags, experiences, attachment downloads)
   only for owning-event organizers. Evaluate any status freely with optional feedback; interviewing requires
   schedule+timezone(default WIB)+format+location (missing fields → Indonesian errors); leaving
   interviewing clears all four; keeping interviewing keeps requirements; feedback visible to
   applicant; location rendered as link only when valid URL; audit records previous/new status and
   feedback presence.

### 8. Admin moderation, skills, users, audit (US14–US18)

1. Admin dashboard shows counts (students, organizations, official vs non-official events,
   applications, total vs blacklisted skill tags); pending org queue shows oldest 5 oldest-first
   with inline approve/reject and reject org retains account. No skill approval queue exists.
2. Verifications page lists all pending orgs newest first 10/page with name, registration date,
   level label, description truncated 150 chars, approve/reject. Organizations page lists all orgs
   10/page with search/filter/status/level/official controls.
3. Skills management: 10/page; search; sort by name/student usage count/vacancy count/last updated;
   filter active vs blacklisted; blacklist/unblacklist only (no create/edit/approve/reject/delete).
   Blacklisting removes all profile/vacancy links and blocks future use; unblacklisting permits
   future use, does not restore removed links, and a seeded tag reappears as a suggestion immediately.
4. Users management: separate active/blocked lists 10/page; search name/username/email/NIM/org
   level; role filter all/student/organization/admin. Block requires reason ≤255; unblock clears;
   blocking leaves events/applications/files intact. Blocking/deleting the single admin account
   refused server-side even via forged action; no path creates a second admin. Web user management
   issues password links only for active non-admin users (invalidates prior, 1h, copyable, no email,
   audited); admin link is CLI-only. Permanently delete non-admin student or org after confirmation
   → cascades profile/experiences/skill links/applications/attachments/password links/organizer
   memberships/created events with vacancies; files cleaned; audited. Organization rejection never
   deletes.
5. Admin events/vacancies pages 10/page with delete confirmation and usual cascade/audit.
6. Audit log page newest first 10/page in Indonesian, read-only; confirm entries for org
   approve/reject, official grant/revoke, skill blacklist/unblacklist, block/unblock, user
   delete, admin/organizer event/vacancy delete, password link issue, student sync, and application
   status/feedback change.

### 9. Pagination and edge cases

- For every collection list, verify 10 items per page and usable page controls preserving filters;
  test page `0`, negative, non-numeric, and far-beyond-last → safe clamped/empty result, never an
  error.
- Test invalid IDs/non-existent records on pages and actions → safe not-found behavior without
  internal details.
- Test malformed/invalid CSV upload → rejected entirely with no account changes.
- Test event edited to past date → rejected; applications to a now-past event still refused
  server-side while existing applications remain viewable.
- Test student-quality edge: pending/rejected org calling organizer action directly → refused.
- Test skill edge: new tag used by two students and one vacancy (3 distinct users) becomes a
  suggestion after the third distinct usage; blacklisting it removes all links and blocks reuse.
