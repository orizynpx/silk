# Implementation Plan: Committee Recruitment Platform Rebuild

**Branch**: `001-committee-recruitment-platform` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-committee-recruitment-platform/spec.md`

## Summary

Rebuild the legacy Committee Recruitment Platform as a single Next.js 16 App Router application on
Vercel. Students are provisioned only through an admin-uploaded CSV roster and enter via an
admin-issued, one-hour, single-use password link; there is no student self-registration, no
self-service password recovery, and no email sending. Exactly one admin account exists and is
created by a deployment seeder from environment-provided username, email, and password; its
forgotten-password link is generated only via a server CLI runnable by whoever has server access.
All roles sign in through one `Username/Email` + password form, with student usernames initially
equal to their NIM; email addresses are used only for login and information records. Only students
have skills and experiences. Skill tags are free-form (no approval queue): students attach tags to
profiles and event organizers attach tags to vacancy requirements, with any non-blacklisted tag
allowed; suggestions show seeded common tags plus tags used by at least 3 distinct users across
profiles and vacancy requirements, and admins blacklist inappropriate tags. The platform covers
student portfolios, organization verification and an admin-granted "official" badge, event and
vacancy management by verified organizations and student organizers, application review and
interview scheduling, private file delivery, and an append-only audit trail. All user-facing copy is
Bahasa Indonesia with Indonesian date/number formatting; code identifiers stay English.

The technical approach uses Next.js 16 Server Components/Actions, Zod validation, React Hook Form,
Prisma against Supabase Postgres (pooled runtime URL + direct migration URL), Supabase Auth through
`@supabase/ssr` for credentials and sessions, and private Supabase Storage buckets for avatars,
application attachments, and uploaded CSV rosters. Binary uploads go directly from the browser to
private Storage using short-lived upload tickets so Vercel's request-body limit cannot truncate
multi-file or 10 MB PDF uploads; the server validates bytes and sizes before committing records.
All lists are server-paginated at 10 items per page, all mutations return the standardized Server
Action result envelope, and every security rule is enforced in server/domain code.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node.js 20.9+ (Vercel serverless runtime), React 19,
Next.js 16.4.5 App Router

**Primary Dependencies**: Existing — `next`, `react`, `react-dom`, `@supabase/ssr`,
`@supabase/supabase-js`, `zod` v4, Tailwind CSS v4, `@base-ui/react`, `lucide-react`, `sonner`.
To add — `prisma` + `@prisma/client` (Prisma ORM 6.x matching the constitution's
`url`/`directUrl` datasource contract), `react-hook-form`, `@hookform/resolvers`; dev — `vitest`,
`@playwright/test`, `tsx` (for Prisma seed/provision scripts). CSV parsing is implemented in-house in
`src/lib/csv.ts`; Indonesian date/time/timezone handling uses `Intl` in `src/lib/datetime.ts`; no
email library is added.

**Storage**: Supabase Postgres accessed via Prisma (`DATABASE_URL` pooled Supavisor port 6543 with
`?pgbouncer=true`; `DIRECT_URL` direct port 5432 for migrations only). Credentials/sessions in
Supabase Auth (`auth.users`). Three private Supabase Storage buckets: `avatars`,
`application-attachments`, and `rosters` (uploaded roster CSV via signed upload tickets). No
application code writes to local disk.

**Testing**: Vitest for domain/unit/integration tests (recommendation sorting, CSV sync,
permission guards, interview state transitions, pagination, normalization, date/timezone helpers,
skill-tag 3-distinct-user suggestion threshold/blacklisting) against a test database; Playwright for
critical end-to-end flows (login throttle, web and CLI password links, single-admin protections,
organization verification/official toggle, apply, review, admin delete cascade, file authorization).
Manual quickstart scenarios in [quickstart.md](./quickstart.md) remain the acceptance runbook.
`npm run lint` and `npm run build` are mandatory gates.

**Target Platform**: Vercel serverless (Next.js 16 on Node.js runtime); modern browsers. Next 16
conventions apply: `src/proxy.ts` replaces `middleware.ts`, async request APIs
(`cookies()`, `headers()`, `params`, `searchParams`), and `cacheComponents: true` is already enabled.

**Performance Goals**: Page-level server pagination (10/page) avoids full-table loads; fixed
top-5 dashboard/queue queries use indexed `ORDER BY ... LIMIT 5`; indexed lookups on normalized
username/email, NIM, event date, application `(vacancy_id, applicant_id)`, and audit timestamp;
file streaming through authorized route handlers; no long-running background work.

**Constraints**: Serverless ephemeral filesystem (no disk writes); Vercel request-body limit
(4.5 MB) sidestepped by direct-to-storage signed upload tickets; pooled DB connections only for
runtime; no email delivery of any kind; Supabase Auth only via `@supabase/ssr` server/browser
clients plus server-only service-role admin client; credentials never exposed to the client; all
user-facing copy Indonesian and all identifiers/errors English; no `any`; Zod at every trust
boundary; Server Actions must return `{ success: true, data } | { success: false, error }`.

**Scale/Scope**: College-scale data (thousands of students, hundreds of organizations/events,
tens of thousands of applications). 20 user stories across 4 roles, ~35 page routes, ~50 Server
Actions, 16 persisted entities, 3 private storage buckets.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|-----------|------|--------|
| I. Architecture & Folder Isolation | App Router under `src/app/`; shared UI in `src/components/ui/`; utilities/clients in `src/lib/`; types in `src/types/`; feature code co-located in `src/features/<feature>/`; no cross-feature internal imports; Server Components default | PASS — target `src/` layout adopted (existing root `app/`, `lib/`, `components/` scaffold is migrated/replaced). Cross-feature capabilities (auth, skills, files, pagination, datetime) live in `src/lib/` or shared feature public entrypoints. |
| II. TypeScript Strict & Validation | `strict: true`, no `any`; Zod at every boundary; RHF + Zod resolver client; Server Actions re-validate with Zod | PASS — shared Zod schemas per feature; `FormData`/action/file metadata parsed with Zod on server. |
| III. Server-First Mutations & Action Contract | All mutations via Server Actions returning discriminated contract; no leaked errors; Route Handlers only webhooks/callbacks | PASS WITH JUSTIFIED DEVIATION — every mutation is a Server Action with the contract. Read-only authenticated file-delivery GET endpoints (`/api/files/*`) are added and justified in Complexity Tracking; they perform no mutations. |
| IV. Authentication & Authorization | Supabase Auth via `@supabase/ssr`; server-side RBAC in proxy and per-action checks; client checks never security boundaries | PASS — legacy custom HMAC cookie auth (`lib/auth.ts`) is removed. Supabase Auth credentials + `@supabase/ssr` sessions; `src/proxy.ts` refreshes cookies and performs optimistic redirects; DAL + every action enforce role, ownership, verification gate, and block state. |
| V. Database Schema Management & Connection Pooling | Prisma schema + committed migrations; pooled `DATABASE_URL` 6543 `?pgbouncer=true`; `DIRECT_URL` 5432 migrations only; both declared in datasource | PASS — Prisma schema includes both; all uniqueness/cascade/partial-index constraints added via migrations. |
| VI. Tailwind CSS & shadcn/ui | Tailwind tokens/utilities; reuse `src/components/ui/` primitives; no arbitrary CSS/`style` unless justified | PASS — screens composed from shared shadcn/Base UI primitives and Tailwind; no new CSS files or inline styles. |
| VII. npm Package Management | npm only, single `package-lock.json`; minimal justified production deps | PASS — only Prisma, RHF/resolvers added to production; no other lockfile. |
| VIII. Serverless-Safe Storage | No local disk writes; uploads in Supabase Storage; private assets via authorized/expiring access; persisted blobs referenced by storage key/URL | PASS — all uploads direct to private Storage buckets; no `fs` writes; DB stores storage keys only; downloads through authorized server routes; short-lived signed upload tickets. |

**Post-Phase 1 re-check**: PASS (same conclusions). No unjustified constitution violations; one
documented read-only file-delivery Route Handler deviation below.

## Project Structure

### Documentation (this feature)

```text
specs/001-committee-recruitment-platform/
├── plan.md              # This file
├── research.md          # Phase 0 decisions and rationale
├── data-model.md        # Phase 1 entities, constraints, cascades, state rules
├── quickstart.md        # Phase 1 validation/run guide
├── contracts/           # Phase 1 interface contracts
│   ├── routes.md
│   ├── actions.md
│   └── files-and-csv.md
└── tasks.md             # Created later by /speckit.tasks (not in this command)
```

### Source Code (repository root)

The repository currently has a root-level `app/`, `lib/`, and `components/` scaffold. Per Constitution
Principle I, the implementation moves to `src/` and replaces the legacy scaffold auth/registration
pages; old student self-registration and custom session code are deleted.

```text
prisma/
├── schema.prisma                     # All models, enums, datasource url/directUrl, relations
├── migrations/                       # Committed SQL migrations (partial unique indexes, checks)
└── seed.ts                           # Seed the single admin (env SEED_ADMIN_*) + common skill tags
scripts/
└── admin-reset-link.ts               # Server CLI: generate 1-hour single-use reset link for the single admin

public/
└── templates/
    └── student-roster-template.csv   # Static downloadable CSV template (headers + example row)

src/
├── app/                              # Next.js App Router
│   ├── layout.tsx
│   ├── page.tsx                      # Redirects to /login or role dashboard
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   ├── register/organization/page.tsx
│   │   └── reset-password/[token]/page.tsx
│   ├── (student)/
│   │   ├── student/dashboard/page.tsx
│   │   ├── student/explore/page.tsx
│   │   ├── student/vacancies/[vacancyId]/page.tsx
│   │   ├── student/applications/page.tsx
│   │   └── portfolio/[identifier]/page.tsx
│   ├── (common)/
│   │   └── profile/page.tsx
│   ├── (organizer)/
│   │   ├── organizer/page.tsx
│   │   ├── organizer/events/page.tsx
│   │   ├── organizer/events/new/page.tsx
│   │   ├── organizer/events/[eventId]/page.tsx
│   │   ├── organizer/events/[eventId]/edit/page.tsx
│   │   ├── organizer/events/[eventId]/team/page.tsx
│   │   ├── organizer/events/[eventId]/vacancies/new/page.tsx
│   │   ├── organizer/vacancies/[vacancyId]/edit/page.tsx
│   │   ├── organizer/applications/page.tsx
│   │   ├── organizer/applications/[applicationId]/page.tsx
│   │   └── organizer/vacancies/[vacancyId]/applications/page.tsx
│   ├── (admin)/
│   │   ├── admin/page.tsx
│   │   ├── admin/organizations/page.tsx     # "Organisasi" page
│   │   ├── admin/verifications/page.tsx
│   │   ├── admin/student-sync/page.tsx
│   │   ├── admin/users/page.tsx
│   │   ├── admin/skills/page.tsx
│   │   ├── admin/events/page.tsx
│   │   ├── admin/vacancies/page.tsx
│   │   └── admin/audit-log/page.tsx
│   └── api/
│       └── files/                           # Read-only authorized file delivery (justified)
│           ├── attachments/[attachmentId]/route.ts
│           ├── applications/[applicationId]/download/route.ts
│           └── avatars/[userId]/route.ts
├── features/
│   ├── auth/                         # login, org signup, password-link set-password, logout, change password
│   ├── students/                     # CSV template sync, sync history, student profile/experiences
│   ├── organizations/                # org profile edit, verification status rules
│   ├── skills/                       # shared skill tag input, suggestion search, admin blacklist/unblacklist
│   ├── events/                       # event CRUD, team management
│   ├── vacancies/                    # vacancy CRUD, explore queries, detail
│   ├── applications/                 # apply, my applications, review, interviews
│   ├── dashboards/                   # student/organizer/admin dashboard read models
│   ├── admin/                        # users (single-admin protections), verifications/organizations, skill blacklist, audit log, deletion
│   └── files/                        # upload tickets, validation, signed download helpers
├── components/
│   ├── ui/                           # shadcn/Base UI primitives (button, dialog, form, table, ...)
│   └── shared/                       # cross-feature presentational helpers (pagination, badges, empty state)
├── lib/
│   ├── prisma.ts                     # Singleton Prisma client (runtime pooled URL)
│   ├── supabase/
│   │   ├── server.ts                 # @supabase/ssr server client (session cookies)
│   │   ├── browser.ts                # @supabase/ssr browser client
│   │   └── admin.ts                  # server-only service-role admin client
│   ├── auth/                         # DAL: getCurrentUser/requireRole/requireOrganizer; throttle; synthetic email
│   ├── domain/                       # shared domain rules used across features
│   │   ├── recommendation.ts         # match counts, recommended rule, deterministic comparators
│   │   ├── official.ts               # derive event official from creator org
│   │   ├── skills.ts                 # normalize/dedup, seed/popularity suggestion rules, blacklist semantics
│   │   ├── pagination.ts             # parse page, page size 10, safe out-of-range
│   │   ├── interview.ts              # interviewing mandatory fields + clearing rules
│   │   └── audit.ts                  # audit action names + transactional writer
│   ├── storage/                      # bucket paths, signed upload tickets, byte validation, cleanup
│   ├── csv.ts                        # RFC 4180-ish parser + roster row schema helpers
│   ├── datetime.ts                   # Indonesian Intl formatting, IANA wall-time conversion
│   ├── validation/                   # shared Zod primitives (normalized identifier, username, password)
│   └── action-result.ts              # ActionResult<T> type + safe error mapping
├── types/                            # shared domain/view types (DTOs, pagination, labels)
└── proxy.ts                          # Next 16 proxy: Supabase session refresh + optimistic redirects
```

```text
tests/
├── unit/                             # Vitest domain logic (recommendation, csv, skills, interview, datetime)
├── integration/                      # Vitest + test DB / auth admin (permissions, cascades, sync, throttle)
└── e2e/                              # Playwright critical role flows
```

**Structure Decision**: Single Next.js web application under `src/` (App Router), matching the
constitution's folder-isolation rules. Shared domain logic used by multiple features is promoted to
`src/lib/domain/`; cross-feature auth/storage clients live in `src/lib/`. Feature-specific UI,
actions, schemas, and hooks stay inside `src/features/<feature>/`. The only route handlers are
read-only authenticated file-delivery GET endpoints under `src/app/api/files/`; all mutations remain
Server Actions. `src/features/skills/` exposes its shared `SkillSelector` and skill actions through a
public entry point consumed by student profile and vacancy features.

## Implementation Phasing

The spec's P1→P4 story order drives implementation increments; each increment keeps `npm run lint`
and `npm run build` green:

1. Foundation: migrate to `src/`, remove legacy auth/self-registration, add Prisma schema/migration,
   Supabase Auth clients + DAL + `proxy.ts`, action envelope, formatting/pagination/audit helpers.
2. P1: auth/data model foundation, admin seeder + CLI reset tool, admin student sync + roster
   template + seeded common skill tags, password-link flow, org signup + admin verification/official
   foundation, throttling/block/password change/logout.
3. P2: student profiles/experiences/avatar, shared skill tag input (free-form tags + seed/3-user
   suggestion rules), explore matching/sorting, apply with direct-upload PDF tickets, My
   Applications, student dashboard, private file routes.
4. P3: organizer event/vacancy CRUD (free-form vacancy skill tags) + cascade deletion with file
   cleanup, team management, application review/interview rules, organizer dashboard, deletion audit.
5. P4: admin dashboard (pending org queue), organizations page + official controls, skill tag
   blacklist/unblacklist, users (single-admin protections, block/unblock/password link for non-admin
   users/permanent delete), admin event/vacancy deletion, audit log view.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Read-only Route Handlers under `src/app/api/files/` (Constitution III limits Route Handlers to webhooks/callbacks) | FR-048/FR-050 require GET downloads with original filenames, 403/404/redirect semantics, whole-application download, and no public object URLs. Server Actions are POST-only mutations and cannot provide native GET file delivery or stream a ZIP response. | Server Action returning a storage signed URL was rejected: signed object URLs are bearer URLs exposed in the network, cannot provide 403/404 HTTP semantics on direct request, and make whole-application ZIP delivery awkward; proxying bytes through an authorization-checked GET route keeps Storage private and enables exact status codes. These handlers perform no data mutations and still use the same server-side authorization checks. |
