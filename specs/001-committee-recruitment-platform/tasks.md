---
description: "Implementation task list for the Committee Recruitment Platform rebuild"
---

# Tasks: Committee Recruitment Platform Rebuild

**Input**: Design documents from `specs/001-committee-recruitment-platform/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md), [.specify/memory/constitution.md](../../.specify/memory/constitution.md)

**Tests**: Included because the plan mandates Vitest unit/integration coverage and Playwright E2E gates (research D16) in addition to the quickstart manual runbook. Write each story's tests first and confirm they fail before implementing.

**Organization**: Tasks are grouped by user story from `spec.md` in priority order (P1 → P4) so each story is independently implementable and testable. The plan's `src/` migration is executed in Phase 1, and its "Foundation" phasing maps to Phase 2.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: Owning user story (`US1`…`US20`); setup, foundational, and polish tasks carry no story label
- Field constraints are cited from `data-model.md` as `Entity.field` rather than duplicated

## Path Conventions

Single Next.js 16 application: `src/app/` (App Router route groups), `src/features/<feature>/`, `src/lib/`, `src/components/`, `prisma/`, `scripts/`, `tests/` — exactly as fixed in [plan.md](./plan.md#source-code-repository-root). Feature-internal imports stay inside `src/features/<feature>/`; shared rules go to `src/lib/domain/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Adopt the constitution's `src/` layout, install justified dependencies, and establish the test and shell scaffolding every story builds on.

- [x] T001 Migrate the legacy root scaffold to the plan's layout: move `app/`→`src/app/`, `lib/`→`src/lib/`, `components/`→`src/components/`, update `tsconfig.json` paths, and delete obsolete custom-session/self-registration code (`lib/auth.ts`, legacy register/login routes, dead demo components) per plan "Source Code"
- [x] T002 Add Prisma, React Hook Form, and test tooling to `package.json` (`prisma`, `@prisma/client`, `react-hook-form`, `@hookform/resolvers`; dev `vitest`, `@playwright/test`, `tsx`) and scripts `db:generate`, `db:migrate`, `db:seed`, `admin:reset-link`, `test`, `test:e2e`, `lint`, `build`
- [ ] T003 [P] Configure `vitest.config.ts` and `playwright.config.ts` plus `tests/unit/`, `tests/integration/`, and `tests/e2e/` directories
- [x] T004 [P] Create `src/app/layout.tsx` with `lang="id"`, metadata, and the role-aware navigation shell (student, organization, admin entries per FR-058) in `src/components/shared/app-shell.tsx`
- [ ] T005 [P] Create shared presentational primitives: `src/components/shared/pagination.tsx`, `src/components/shared/status-badge.tsx`, `src/components/shared/official-badge.tsx`, and `src/components/shared/empty-state.tsx`
- [ ] T006 [P] Add `public/templates/student-roster-template.csv` with the exact headers and example row from `contracts/files-and-csv.md`
- [ ] T007 [P] Add `.env.example` documenting `DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `SEED_ADMIN_*` from `quickstart.md`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, auth/data-access, shared domain rules, and storage plumbing that every user story depends on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Data layer

- [x] T008 Create `prisma/schema.prisma` with the datasource `url = env("DATABASE_URL")` / `directUrl = env("DIRECT_URL")` and every model/enum from `data-model.md`, encoding constraints for `User.authUserId`, `User.id/name/username/email/authEmail/role/avatarStorageKey/blockedAt/blockReason`, `StudentProfile.userId/nim/faculty/studyProgram/entryYear/bio/lastSyncedAt`, `OrganizationProfile.userId/level/description/verificationStatus/verifiedAt/official`, `StudentSyncRun.createdCount/updatedCount/skippedCount/failedCount/conflicts`, `Experience.title/description`, `Skill.name/normalizedName/blacklisted/seeded`, `UserSkill(userId, skillId)`, `Event.name/description/eventDate/createdById`, `EventOrganizer.eventId/userId/role`, `Vacancy.division/description/status`, `VacancySkill(vacancyId, skillId)`, `VacancyApplication.vacancyId/status/interviewScheduledAt/interviewTimezone/interviewFormat/interviewLocation/feedback`, `DocumentAttachment.storageKey/originalFilename/mimeType/sizeBytes`, `PasswordResetToken.tokenHash/expiresAt/usedAt/invalidatedAt`, `AuditLogEntry.actorId/actorName/action/targetType/targetId/metadata`, and `LoginAttempt.identifier/ip/failedCount/windowStartedAt/lockedUntil` (data-model.md)
- [x] T009 Create the initial committed migration under `prisma/migrations/` adding DB-level rules not expressible in Prisma: partial unique index for one `creator` per event, partial unique active `PasswordResetToken` per user, `official ⇒ verified` check on `OrganizationProfile`, interview-field coherence check on `VacancyApplication`, and an append-only UPDATE/DELETE guard/trigger on `AuditLogEntry` (data-model.md `EventOrganizer.role`, `PasswordResetToken.usedAt`, `OrganizationProfile.official`, `VacancyApplication.interviewScheduledAt`, `AuditLogEntry.action`); run `npm run db:generate`
- [x] T010 Create `prisma/seed.ts` that provisions the single admin from `SEED_ADMIN_*` env vars and seeds common skill tags with `seeded = true` (data-model.md `User.role`, `User.username`, `User.authEmail`, `Skill.normalizedName`, `Skill.seeded`), and is idempotent so no second admin can be created

### Shared runtime

- [x] T011 [P] Create the Prisma singleton `src/lib/prisma.ts` using the pooled runtime URL
- [x] T012 [P] Create `src/lib/supabase/server.ts`, `src/lib/supabase/browser.ts`, and `src/lib/supabase/admin.ts` (`@supabase/ssr` clients plus server-only service-role client)
- [ ] T013 [P] Implement `src/lib/action-result.ts` with the `ActionResult<T>` envelope and safe Indonesian error mapping from `contracts/actions.md`
- [ ] T014 [P] Implement `src/lib/validation/index.ts` Zod primitives for normalized identifiers, username, email, password strength (≥8, upper/lower/digit), and page params
- [ ] T015 [P] Implement `src/lib/datetime.ts` with Indonesian `Intl` date/number formatting, `Asia/Jakarta` "today", WIB labels, and IANA wall-time conversion (FR-052)
- [ ] T016 [P] Implement `src/lib/domain/pagination.ts` with `PAGE_SIZE = 10`, safe page parsing/clamping, and filter-preserving page metadata (contracts/routes.md "Pagination Contract")
- [ ] T017 [P] Implement `src/lib/domain/official.ts` deriving event official status from the creator's `OrganizationProfile.official` + `verificationStatus` (data-model.md "Derived Read Models")
- [ ] T018 [P] Implement `src/lib/domain/skills.ts`: normalize/dedupe ≤50-char tags, seeded-or-3-distinct-user suggestion filter across `UserSkill` and `VacancySkill`, idempotent attach, and blacklist removal semantics (data-model.md `Skill.name/normalizedName/blacklisted/seeded`, `UserSkill.userId/skillId`, `VacancySkill.vacancyId/skillId`)
- [ ] T019 [P] Implement `src/lib/domain/audit.ts` with the action-code constants and a transactional `writeAuditEntry` that persists actor snapshots and metadata (data-model.md `AuditLogEntry.actorId/actorName/action/targetType/targetId/metadata`)
- [ ] T020 [P] Implement `src/lib/csv.ts` as an in-memory CSV parser with BOM tolerance, header-order tolerance, and roster row schema helpers (contracts/files-and-csv.md "Student Roster CSV Contract")
- [ ] T021 [P] Implement `src/lib/storage/index.ts`: bucket constants, upload-ticket signing, magic-byte/size validation, and best-effort object cleanup with logging (contracts/files-and-csv.md "Private Storage Buckets"/"Upload Ticket Flow")
- [x] T022 Implement `src/lib/auth/dal.ts` with `getCurrentUser`, `requireRole`, `requireVerifiedOrganizerOrStudent`, block-state sign-out, and reuse by every page/action (FR-053, contracts/routes.md "Access Guards")
- [x] T023 Implement `src/proxy.ts` (Next 16 proxy) for Supabase session refresh plus optimistic public/protected/role redirects, keeping real authorization in the DAL (research D5)
- [ ] T024 Implement `createUploadTicket` in `src/features/files/actions.ts` with per-purpose authorization and metadata pre-checks for avatars, application PDFs, and admin roster CSV (contracts/actions.md)
- [ ] T025 [P] Add unit tests for pagination, datetime, skills rules, CSV parsing, official derivation, and audit metadata in `tests/unit/`

**Checkpoint**: Schema, seeded admin, auth DAL, shared domain helpers, and storage tickets are ready — user stories can proceed.

---

## Phase 3: User Story 1 — Admin syncs students from the college main database (Priority: P1) 🎯 MVP

**Goal**: Provision student accounts only through an admin-uploaded CSV roster, with template download, per-row conflict reporting, additive updates, and no self-registration.

**Independent Test**: Upload a CSV with valid, new, updated, and conflicting rows; verify created/updated/skipped counts and per-row reasons, that existing student-owned data is untouched, and that no student registration page exists.

### Tests for User Story 1

- [ ] T026 [P] [US1] Write failing integration tests for roster ingestion (create, update-by-NIM, conflicts, cross-account collisions, no deletes) in `tests/integration/student-sync.test.ts`

### Implementation for User Story 1

- [ ] T027 [US1] Implement `src/features/students/schemas.ts` with the roster row schema and result types for NIM (≤15), name (≤255), optional email, faculty (≤100), study program (≤100), and optional entry year (1900–2100) (data-model.md `StudentProfile.nim`, `StudentProfile.faculty`, `StudentProfile.studyProgram`, `StudentProfile.entryYear`, `User.name`, `User.email`)
- [ ] T028 [US1] Implement `src/features/students/sync.ts`: parse roster bytes, create missing student `User` (including `authUserId` linkage) + `StudentProfile` with synthetic `authEmail` and no password, update identity fields by NIM only, skip rows on conflict, persist `StudentSyncRun` counts/conflicts, write `student_sync.completed` audit, and compensate on failure (data-model.md `User.username/authEmail/role`, `User.authUserId`, `StudentProfile.userId/lastSyncedAt`, `StudentSyncRun.createdCount/updatedCount/skippedCount/failedCount/conflicts`)
- [ ] T029 [US1] Implement `runStudentSync` in `src/features/students/actions.ts` consuming a roster upload ticket and returning the summary + Indonesian per-row reasons (contracts/actions.md, contracts/files-and-csv.md "Behavior")
- [ ] T030 [US1] Build `src/app/(admin)/admin/student-sync/page.tsx` with template link, upload form, result summary, conflict table, and paginated sync history (10/page)
- [ ] T031 [US1] Add a regression check in `tests/integration/no-self-registration.test.ts` asserting no student self-registration or account-creation path exists after removing legacy pages (FR-001, FR-057)

**Checkpoint**: Students can be provisioned and re-synced safely; MVP account base exists.

---

## Phase 4: User Story 2 — First-time access via admin-issued password links (Priority: P1)

**Goal**: Issue copyable single-use 1-hour password links (web for non-admins, CLI for the single admin), redeem them to set a password and sign in, with no self-service recovery.

**Independent Test**: Generate a link for a synced student, set a password through it, sign in with NIM, and confirm reuse/expiry/newer-link invalidation is rejected.

### Tests for User Story 2

- [ ] T032 [P] [US2] Write failing integration tests for token issuance, single-use consumption, expiry, prior-link invalidation, and CLI admin reset in `tests/integration/password-links.test.ts`

### Implementation for User Story 2

- [ ] T033 [P] [US2] Implement `src/lib/domain/password-reset.ts` with SHA-256 hashing, transactional issuance that invalidates prior active tokens, and conditional single-use consumption (data-model.md `PasswordResetToken.tokenHash/expiresAt/usedAt/invalidatedAt`)
- [ ] T034 [US2] Implement `setPasswordFromToken` in `src/features/auth/actions.ts` to validate the token, atomically consume it, update the Supabase Auth password, sign the user in, and return the role-dashboard redirect (contracts/actions.md)
- [ ] T035 [US2] Implement `issuePasswordResetLink` in `src/features/admin/actions.ts` for active non-admin users only, returning the copyable URL once and auditing `password_link.issued` (FR-005, FR-046)
- [ ] T036 [US2] Create `scripts/admin-reset-link.ts` to issue the same single-use 1-hour link for the single admin, audit as CLI/system, and print the absolute `/reset-password/<token>` URL (contracts/actions.md "Admin password reset CLI")
- [ ] T037 [US2] Build `src/app/(auth)/reset-password/[token]/page.tsx` with password + confirmation form, Indonesian invalid/expired/used messaging, and success redirect to the role dashboard
- [ ] T038 [US2] Build the login surface `src/app/(auth)/login/page.tsx` + `src/features/auth/login-form.tsx` with a single "Username/Email" field, password field, "Masuk", organization signup link, and the "Lupa kata sandi? Hubungi admin." notice (FR-004, FR-058)

**Checkpoint**: Provisioned students and all non-admin users can set passwords and sign in through issued links.

---

## Phase 5: User Story 3 — Organization registration, verification, and official status (Priority: P1)

**Goal**: Self-register organizations into a pending state, gate organizer features on verification, and implement unified approve/reject plus the admin-assigned official distinction.

**Independent Test**: Register an organization, confirm organizer routes/actions are blocked while pending, approve it as admin, flag it official, and observe official inheritance on its events.

### Tests for User Story 3

- [ ] T039 [P] [US3] Write failing integration tests for org registration normalization/uniqueness, pending gating, approve/reject transitions, official grant/revoke guards, and re-application by profile edit in `tests/integration/organizations.test.ts`

### Implementation for User Story 3

- [ ] T040 [US3] Implement `src/features/organizations/schemas.ts` and the shared transition service `src/features/organizations/verification.ts` for create→pending, approve, unified reject (clear verified/official, keep account), profile-edit re-application, official grant/revoke rules, and transactional audit emission inside the service for every decision (`organization.approved`, `organization.rejected`, `organization.official_granted`, `organization.official_revoked`) (data-model.md `OrganizationProfile.userId/level/description/verificationStatus/verifiedAt/official`, contracts/actions.md "Audit Actions Emitted")
- [ ] T041 [US3] Implement `registerOrganization` in `src/features/auth/actions.ts` creating the Supabase Auth user (`email_confirm: true`, no email) plus `User` (including `authUserId` linkage) and pending `OrganizationProfile` atomically with compensation and duplicate messages (data-model.md `User.name/username/email/authEmail/role`, `User.authUserId`, `OrganizationProfile.userId/level`)
- [ ] T042 [US3] Build `src/app/(auth)/register/organization/page.tsx` with name, username, email, password/confirmation, level, and optional description; sign in and redirect to `/organizer` on success
- [ ] T043 [US3] Implement `updateOrganizationProfile` in `src/features/organizations/actions.ts` and the organization branch of `src/app/(common)/profile/page.tsx` (with avatar upload via the shared `updateAvatar`), enforcing verified-preserves-official and rejected→pending rules and read-only username/email (FR-008, FR-018)
- [ ] T044 [US3] Add the organizer access gate to `src/app/(organizer)/layout.tsx` and guard helpers so pending/rejected organizations are blocked server-side with Indonesian explanations while students are treated as verified (FR-021)
- [ ] T045 [US3] Implement event/vacancy official badge rendering via `src/components/shared/official-badge.tsx` wired to `src/lib/domain/official.ts` (no stored self-declared flag) (FR-022, FR-043)

**Checkpoint**: The recruiting side can register, be verified, and carry the official distinction.

---

## Phase 6: User Story 4 — Authentication security and account lifecycle (Priority: P1)

**Goal**: Complete shared login hardening: identifier normalization, persistent throttling, block enforcement, password change, logout, root/role routing, and unknown-role denial.

**Independent Test**: Trigger the sixth-attempt throttle, block/unblock a user, change a password, log out, and verify root/role redirects and the 403 path.

### Tests for User Story 4

- [ ] T046 [P] [US4] Write failing integration tests for throttling (5 failures/15-minute lockout), blocked-account sign-out, role landing, and unknown-role 403 in `tests/integration/auth-lifecycle.test.ts`

### Implementation for User Story 4

- [ ] T047 [US4] Implement `src/lib/auth/throttle.ts` with upsert-by-`(identifier, ip)` counters, 15-minute windows/lockouts, and success reset (data-model.md `LoginAttempt.identifier/ip/failedCount/windowStartedAt/lockedUntil`)
- [ ] T048 [US4] Harden `login` in `src/features/auth/actions.ts`: trim/lowercase identifier, resolve `username|email` to `authEmail`, enforce throttle and blocked state before credentials, use Supabase password grant, and return the role dashboard redirect (FR-009, FR-010, FR-012)
- [ ] T049 [US4] Wire `src/proxy.ts` + `src/lib/auth/dal.ts` for `/` redirect, role landing redirects, blocked sign-out with reason, and 403 handling for unknown/tampered roles (FR-011, FR-012)
- [ ] T050 [US4] Implement `changePassword` and `logout` in `src/features/auth/actions.ts` and their controls in `src/app/(common)/profile/page.tsx` and `src/components/shared/app-shell.tsx`; also implement the admin branch of `src/app/(common)/profile/page.tsx` with an admin-only profile update action allowing the single admin to edit only own name/avatar/password while username and email stay read-only (FR-013, FR-014, data-model.md `User.name/avatarStorageKey`)
- [ ] T051 [US4] Create the minimal role landing pages `src/app/(student)/student/dashboard/page.tsx`, `src/app/(organizer)/organizer/page.tsx`, and `src/app/(admin)/admin/page.tsx` plus `src/app/forbidden.tsx` (403) so routing works before dashboard content lands

**Checkpoint**: Every role has secure sign-in, lifecycle controls, and correct landing behavior.

---

## Phase 7: User Story 20 — Primarily Indonesian user-facing experience (Priority: P1)

**Goal**: Centralize Indonesian copy/status labels and Indonesian date-number formatting, then apply them across the P1 surfaces.

**Independent Test**: Run a copy audit over login, reset, registration, sync, profile, and error states; find no English-only user-facing strings and verify Indonesian date/number output.

### Implementation for User Story 20

- [ ] T052 [US20] Create `src/lib/copy.ts` with Indonesian labels for roles, application statuses (Menunggu/Wawancara/Diterima/Ditolak), organization levels/statuses, validation phrases, and audit action labels (FR-051)
- [ ] T053 [P] [US20] Apply `src/lib/copy.ts` and `src/lib/datetime.ts` across the P1 pages/forms (login, reset, register, student sync, profile, shared shell) replacing ad-hoc strings and raw dates/numbers (FR-051, FR-052)
- [ ] T054 [P] [US20] Add a copy-audit test in `tests/e2e/indonesian-copy.spec.ts` asserting status labels, the "Lupa kata sandi? Hubungi admin." prompt, WIB timezone labels, and `id-ID` date formatting on rendered screens

**Checkpoint**: The P1 experience is Indonesian-first and ready for demo.

---

## Phase 8: User Story 5 — Student portfolio: profile, experiences, and skills (Priority: P2)

**Goal**: Let students maintain avatar, bio, entry year, login identifier, experiences, and free-form skill tags, and expose an authenticated portfolio view.

**Independent Test**: Edit a profile, upload/replace an avatar, CRUD experiences, add free-form tags, confirm seeded/popular suggestions and the 3-distinct-user threshold, and view the portfolio by username/NIM/ID.

### Tests for User Story 5

- [ ] T055 [P] [US5] Write failing integration tests for profile identifier updates, experience ownership, skill attach/detach idempotency, and suggestion threshold behavior in `tests/integration/student-profile.test.ts`

### Implementation for User Story 5

- [ ] T056 [US5] Implement `updateStudentProfile` in `src/features/students/actions.ts` with read-only academic fields, editable avatar/bio/entry year/username/email, uniqueness checks, and Supabase Auth email sync (data-model.md `StudentProfile.userId/entryYear/bio`, `User.username/email/authEmail/avatarStorageKey`, `User.authUserId`), and move `updateAvatar` into `src/features/files/actions.ts` as a shared signed-in action usable by students, organizations, and admins (contracts/actions.md)
- [ ] T057 [US5] Implement experience schemas and `createExperience`/`updateExperience`/`deleteExperience` in `src/features/students/actions.ts`, student-owner only (data-model.md `Experience.title/description`)
- [ ] T058 [P] [US5] Build the shared `src/features/skills/skill-selector.tsx` client component and `searchSkillTags`/`addUserSkill`/`removeUserSkill` actions consuming `src/lib/domain/skills.ts` (contracts/actions.md "Skill Tag Actions")
- [ ] T059 [US5] Build the student branch of `src/app/(common)/profile/page.tsx` with avatar upload flow, bio/entry-year form, login username/email fields, and experience CRUD UI
- [ ] T060 [US5] Build `src/app/(student)/portfolio/[identifier]/page.tsx` resolving account ID, username, or NIM; show avatar/initials, bio, non-blacklisted skills, academic info, owner edit affordance, and experiences paginated 10/page (FR-015, contracts/routes.md)
- [ ] T061 [US5] Add avatar rendering through `/api/files/avatars/{userId}` with initials fallback in profile/portfolio and other avatar consumers (FR-050)

**Checkpoint**: Students can present a complete, moderated portfolio.

---

## Phase 9: User Story 6 — Explore vacancies with search, skill filters, and matching (Priority: P2)

**Goal**: List only OPEN vacancies with search, AND-combined skill filters, official-only filter, per-card match counts/highlights, recommendation badges, and deterministic ordering.

**Independent Test**: Seed OPEN/CLOSED/official/non-official vacancies, then verify search, filters, match counts, recommendation sorting, official tie-breaks, and the detail states.

### Tests for User Story 6

- [ ] T062 [P] [US6] Write failing unit tests for recommendation comparators and failing integration tests for explore filtering/sorting/pagination in `tests/unit/recommendation.test.ts` and `tests/integration/explore.test.ts`

### Implementation for User Story 6

- [ ] T063 [P] [US6] Implement `src/lib/domain/recommendation.ts` for matched/required counts, the ≥50%-with-≥1-skill recommendation rule, and the recommended → official → `createdAt desc, id asc` comparator (data-model.md "Derived Read Models")
- [ ] T064 [US6] Implement the explore query in `src/features/vacancies/queries.ts` with OPEN-only filtering, case-insensitive division/event search, AND skill filters, official-only filter, and 10/page pagination
- [ ] T065 [US6] Build `src/app/(student)/student/explore/page.tsx` with search/filter controls, pagination, and `src/features/vacancies/vacancy-card.tsx` showing event, organizer, required skills with viewer highlights, match count, "tidak ada skill khusus yang dibutuhkan", and badges
- [ ] T066 [US6] Build `src/app/(student)/student/vacancies/[vacancyId]/page.tsx` detail with event date, status, description, skills, organizer, applied-state summary, closed state, organizer-of-event refusal, and the apply entry point (FR-030)

**Checkpoint**: Discovery delivers ranked, filterable OPEN vacancies.

---

## Phase 10: User Story 7 — Apply with PDF documents and track applications (Priority: P2)

**Goal**: Submit one validated multi-PDF application per vacancy with server-side eligibility checks and view "Lamaran Saya".

**Independent Test**: Apply with multiple PDFs, attempt duplicates/invalid files/closed/past/own-event submissions, and verify My Applications listing.

### Tests for User Story 7

- [ ] T067 [P] [US7] Write failing integration tests for application eligibility, PDF size/type/magic-byte validation, duplicate races, cleanup on failure, and status defaults in `tests/integration/applications.test.ts`

### Implementation for User Story 7

- [ ] T068 [US7] Implement `src/features/applications/schemas.ts` and `submitApplication` in `src/features/applications/actions.ts`: verify uploaded objects, enforce OPEN/date/own-event rules, create `pending` application plus `DocumentAttachment` rows in one transaction relying on the DB unique `(vacancyId, applicantId)` pair to reject concurrent duplicates, and map unique-race failures to "Kamu sudah melamar lowongan ini" while cleaning up staged objects (data-model.md `VacancyApplication.vacancyId/applicantId/status`, `DocumentAttachment.storageKey/originalFilename/mimeType/sizeBytes`)
- [ ] T069 [US7] Build `src/features/applications/application-form.tsx` with multi-file PDF selection and the direct-to-Storage ticket flow, wired into the vacancy detail page (contracts/files-and-csv.md "Upload Ticket Flow")
- [ ] T070 [US7] Build `src/app/(student)/student/applications/page.tsx` ("Lamaran Saya") listing own applications 10/page with vacancy/event/status labels and detail links (FR-033)

**Checkpoint**: Students can convert discovery into tracked applications safely.

---

## Phase 11: User Story 8 — Student dashboard (Priority: P2)

**Goal**: Summarize counts, latest applications, ranked recommendations excluding applied vacancies, upcoming interviews, and rejection feedback.

**Independent Test**: Seed applications/vacancies for a student and verify counts, recommendation exclusions/ranking, interview ordering, and rejection notes.

### Tests for User Story 8

- [ ] T071 [P] [US8] Write failing integration tests for dashboard read models (counts, top-5 recommendations, upcoming interviews, rejection notes) in `tests/integration/student-dashboard.test.ts`

### Implementation for User Story 8

- [ ] T072 [P] [US8] Implement the shared upcoming-interview read model in `src/lib/domain/interview.ts` (`status = interviewing`, future schedule, soonest-first, limit 5) reused by both dashboards (data-model.md "Derived Read Models", `VacancyApplication.status/interviewScheduledAt`)
- [ ] T073 [US8] Implement `src/features/dashboards/student.ts` read queries for totals, per-status counts, latest 5, top-5 recommendations with exclusions, upcoming interviews, and rejection notes
- [ ] T074 [US8] Build the student dashboard UI in `src/app/(student)/student/dashboard/page.tsx` including the skills prompt when empty, official badges, URL-aware interview locations, and Indonesian formatting (FR-034)

**Checkpoint**: Students have a functional home surface.

---

## Phase 12: User Story 19 — Authorized private file downloads (Priority: P2)

**Goal**: Deliver attachments, whole-application ZIPs, and avatars only through authorized read-only routes with correct 200/302/403/404 semantics and original filenames.

**Independent Test**: Request downloads as applicant, owning-event organizer, unrelated user, admin, and anonymous; verify status codes, filenames, ZIP contents, and absence of public URLs.

### Tests for User Story 19

- [ ] T075 [P] [US19] Write failing integration/E2E tests for attachment/avatar/ZIP authorization, unauthenticated redirects, missing-file 404s, and RFC 5987 filenames in `tests/integration/file-delivery.test.ts`

### Implementation for User Story 19

- [ ] T076 [P] [US19] Implement the shared authorization helper in `src/features/files/authorization.ts` (applicant, any owning-event organizer, or admin) plus signed server-side fetch helpers
- [ ] T077 [P] [US19] Implement `src/app/api/files/attachments/[attachmentId]/route.ts` streaming bytes with `Content-Disposition: attachment; filename*=UTF-8''…` and `private, no-store`
- [ ] T078 [P] [US19] Implement `src/app/api/applications/[applicationId]/download/route.ts` producing a ZIP of all attachments preserving filenames
- [ ] T079 [P] [US19] Implement `src/app/api/files/avatars/[userId]/route.ts` for authenticated image delivery with 404 when absent
- [ ] T080 [US19] Wire attachment/ZIP download links into `src/app/(student)/student/vacancies/[vacancyId]/page.tsx` and `src/app/(organizer)/organizer/applications/[applicationId]/page.tsx` (FR-048)

**Checkpoint**: Personal documents and avatars are private and correctly authorized.

---

## Phase 13: User Story 9 — Organizer events (Priority: P3)

**Goal**: Verified organizations and student organizers create, list, edit by creator/owner, delete by any organizer or admin, and browse the event hub with official inheritance.

**Independent Test**: Create events as a verified organization and as a student, check role permissions, official inheritance, pagination, and cascading deletion.

### Tests for User Story 9

- [ ] T081 [P] [US9] Write failing integration tests for event create/edit/delete permissions, past-date rejection, creator attachment, and official derivation in `tests/integration/events.test.ts`

### Implementation for User Story 9

- [ ] T082 [US9] Implement `src/features/events/schemas.ts` and `createEvent`/`updateEvent` in `src/features/events/actions.ts`, enforcing `Asia/Jakarta` today-or-later dates, atomic creator attachment, creator/owner-only edit, and the organizer verification gate (data-model.md `Event.name/description/eventDate/createdById`, `EventOrganizer.role`)
- [ ] T083 [US9] Implement `deleteEvent` in `src/features/events/actions.ts` for any organizer or admin with confirmation, collecting attachment keys and writing `event.deleted` audit (FR-055)
- [ ] T084 [P] [US9] Implement the event cascade/storage-cleanup service in `src/features/events/delete.ts` (delete vacancies, applications, attachments, skill and organizer links; best-effort object removal)
- [ ] T085 [US9] Build `src/app/(organizer)/organizer/events/page.tsx` (newest first, 10/page, vacancy counts) and `src/app/(organizer)/organizer/events/new/page.tsx`
- [ ] T086 [US9] Build `src/app/(organizer)/organizer/events/[eventId]/page.tsx` hub and `.../edit/page.tsx` with role-aware entries (creator/owner edit/team/applications; all organizers delete) (FR-024)

**Checkpoint**: Events exist as containers with correct permissions and official derivation.

---

## Phase 14: User Story 10 — Organizer vacancies (Priority: P3)

**Goal**: Any organizer creates/edits/deletes vacancies with status and free-form required skill tags, replacing skill sets wholesale.

**Independent Test**: As a manager, create/edit a vacancy with tags, toggle CLOSED, verify replacement and exploration effects, and delete with cascade.

### Tests for User Story 10

- [ ] T087 [P] [US10] Write failing integration tests for vacancy CRUD permissions, skill-set replacement, blacklist refusal, closed effects, and deletion cascade in `tests/integration/vacancies.test.ts`

### Implementation for User Story 10

- [ ] T088 [US10] Implement `src/features/vacancies/schemas.ts` and `createVacancy`/`updateVacancy`/`deleteVacancy` in `src/features/vacancies/actions.ts` using the shared tag input rules and wholesale skill replacement (data-model.md `Vacancy.division/description/status`, `VacancySkill.vacancyId/skillId`)
- [ ] T089 [US10] Build `src/app/(organizer)/organizer/events/[eventId]/vacancies/new/page.tsx` and `src/app/(organizer)/organizer/vacancies/[vacancyId]/edit/page.tsx` with the shared `SkillSelector` and confirmation delete
- [ ] T090 [US10] Implement vacancy cascade/storage cleanup and `vacancy.deleted` audit in `src/features/vacancies/delete.ts`
- [ ] T091 [US10] Integrate the paginated vacancy list (skills + application counts) into `src/app/(organizer)/organizer/events/[eventId]/page.tsx` (10/page, filters preserved)

**Checkpoint**: Vacancies are fully manageable and visible in their event.

---

## Phase 15: User Story 11 — Event team management (Priority: P3)

**Goal**: Let creator/owner search users, add owners/managers, remove members, and switch roles while protecting the creator and self.

**Independent Test**: Add a student and organization, exercise creator/self protections, toggle owner⇄manager, and confirm unauthorized roles are refused.

### Tests for User Story 11

- [ ] T092 [P] [US11] Write failing integration tests for team search limits, direct-add duplicates, creator immutability, self-removal refusal, and role switching in `tests/integration/team.test.ts`

### Implementation for User Story 11

- [ ] T093 [US11] Implement `src/features/events/team.ts` domain rules and `searchTeamCandidates`/`addTeamMember`/`removeTeamMember`/`changeTeamMemberRole` actions: ≥2-char search capped at 5 non-members matched by name or NIM, creator/self protections, and reliance on the unique `(eventId, userId)` pair plus partial unique creator index (data-model.md `EventOrganizer.eventId/userId/role`)
- [ ] T094 [US11] Build `src/app/(organizer)/organizer/events/[eventId]/team/page.tsx` with 10/page membership, search results, add-as-owner/manager, remove, and role switch controls
- [ ] T095 [US11] Enforce creator/owner-only mutations and read-only visibility server-side in `src/features/events/team.ts` and the team UI in `src/app/(organizer)/organizer/events/[eventId]/team/page.tsx` (FR-026, FR-027)

**Checkpoint**: Event collaboration works with protected creator ownership.

---

## Phase 16: User Story 12 — Application review and interview scheduling (Priority: P3)

**Goal**: Organizers inspect applicant snapshots, set any status with optional feedback, and maintain the interviewing field rules with audit.

**Independent Test**: From the index and per-vacancy list, open an application, move through all statuses, require interview fields on `interviewing`, clear them on leave, and confirm feedback visibility and audit entries.

### Tests for User Story 12

- [ ] T096 [P] [US12] Write failing unit/integration tests for interview state rules, free status transitions, feedback visibility, and `application.updated` audit metadata in `tests/unit/interview.test.ts` and `tests/integration/application-review.test.ts`

### Implementation for User Story 12

- [ ] T097 [US12] Extend `src/lib/domain/interview.ts` with state rules: mandatory schedule/timezone(default WIB)/format/location while interviewing, clearing on leave, URL-only location rendering, consuming the shared upcoming-interview read model created by T072 rather than reimplementing it (data-model.md `VacancyApplication.interviewTimezone/interviewFormat/interviewLocation/feedback`)
- [ ] T098 [US12] Implement `updateApplicationEvaluation` in `src/features/applications/actions.ts` with no transition restrictions, optional feedback per the canonical nullable field, ownership authorization, and transactional `application.updated` audit with `previousStatus`/`newStatus`/`feedbackPresence` (contracts/actions.md; data-model.md `VacancyApplication.feedback`, `AuditLogEntry.metadata`)
- [ ] T099 [US12] Build `src/app/(organizer)/organizer/applications/page.tsx` and `src/app/(organizer)/organizer/vacancies/[vacancyId]/applications/page.tsx` (newest first, 10/page)
- [ ] T100 [US12] Build `src/app/(organizer)/organizer/applications/[applicationId]/page.tsx` with applicant snapshot (academic or "belum dilengkapi", non-blacklisted skills, experiences, downloads) and the evaluation/interview form with WIB formatting
- [ ] T101 [US12] Gate all review pages/actions under `src/app/(organizer)/organizer/applications/` and `src/features/applications/actions.ts` to owning-event organizers, allowing admins file download only with no review UI (FR-036, FR-037)

**Checkpoint**: Recruiting decisions and interviews are operable and auditable.

---

## Phase 17: User Story 13 — Organizer dashboard (Priority: P3)

**Goal**: Show pending/rejected guidance and, for verified organizations/students, level, counts, funnel, events, interviews, and collaborators.

**Independent Test**: Load the dashboard as pending, rejected, verified organization, and student accounts and verify banners, counts, lists, and past-event marking.

### Tests for User Story 13

- [ ] T102 [P] [US13] Write failing integration tests for organizer dashboard read models (funnel, counts, top-5 interviews/collaborators, pending banners) in `tests/integration/organizer-dashboard.test.ts`

### Implementation for User Story 13

- [ ] T103 [US13] Implement `src/features/dashboards/organizer.ts` queries for level/verified-since, events/open vacancies/applications counts, per-status funnel with pending emphasis, own events with roles and past marking, upcoming interviews, and collaborators
- [ ] T104 [US13] Build `src/app/(organizer)/organizer/page.tsx` with pending/rejected banners ("Akun sedang ditinjau admin — kamu belum dapat membuat kegiatan"), verified/student overview, funnel highlighting "perlu ditinjau", and fixed top-5 lists (FR-039)

**Checkpoint**: Organizers have an operational home and unverified accounts get clear guidance.

---

## Phase 18: User Story 14 — Admin dashboard (Priority: P4)

**Goal**: Surface platform counts and the oldest 5 pending organization verifications with inline decisions.

**Independent Test**: Seed platform data and pending organizations; verify counts, oldest-first queue limit 5, and inline approve/reject.

### Tests for User Story 14

- [ ] T105 [P] [US14] Write failing integration tests for admin dashboard counts and oldest-5 queue ordering/actions in `tests/integration/admin-dashboard.test.ts`

### Implementation for User Story 14

- [ ] T106 [US14] Implement `src/features/dashboards/admin.ts` counts (students, organizations, official vs non-official events, applications, skills vs blacklisted) and the oldest-5 pending queue query
- [ ] T107 [US14] Build `src/app/(admin)/admin/page.tsx` with stats cards and inline approve/reject wired to the shared organization transition service that writes audit transactionally per T040 (FR-040, SC-007)

**Checkpoint**: Admins have immediate platform health and moderation entry points.

---

## Phase 19: User Story 15 — Organization verification pages and official controls (Priority: P4)

**Goal**: Provide a pending-only verifications page and an all-organizations "Organisasi" page with search/filter, unified decisions, and official grant/revoke.

**Independent Test**: Approve/reject from both pages, filter organizations, toggle official only on verified organizations, and confirm rejected organizations can re-apply.

### Tests for User Story 15

- [ ] T108 [P] [US15] Write failing integration tests for verifications/organizations listing filters, pagination, unified decisions, and official-control guards in `tests/integration/admin-organizations.test.ts`

### Implementation for User Story 15

- [ ] T109 [US15] Implement `approveOrganization`/`rejectOrganization`/`setOrganizationOfficial` in `src/features/admin/actions.ts` delegating to the shared transitions (which emit the transactional audit entries per T040), refusing official on non-verified (data-model.md `OrganizationProfile.verificationStatus/verifiedAt/official`)
- [ ] T110 [US15] Build `src/app/(admin)/admin/verifications/page.tsx`: pending newest first, 10/page, name/registration/level/description truncated at 150 chars, approve/reject
- [ ] T111 [US15] Build `src/app/(admin)/admin/organizations/page.tsx`: all statuses, search/filter by status/name/level, 10/page, decisions, and official toggles for verified organizations (FR-042, FR-043)

**Checkpoint**: Moderation is available from both the queue and the full organization directory.

---

## Phase 20: User Story 16 — Skill tag moderation (Priority: P4)

**Goal**: Let admins browse/sort/filter skills and blacklist/unblacklist them with link removal and future-use blocking.

**Independent Test**: Blacklist a used tag, verify links disappear and new use is refused, then unblacklist and verify seeded suggestions return.

### Tests for User Story 16

- [ ] T112 [P] [US16] Write failing integration tests for blacklist link removal, future-use refusal, unblacklist semantics, and search/sort/filter in `tests/integration/skill-moderation.test.ts`

### Implementation for User Story 16

- [ ] T113 [US16] Implement `blacklistSkillTag`/`unblacklistSkillTag` in `src/features/skills/actions.ts` removing `UserSkill`/`VacancySkill` links transactionally, auditing, and enforcing blacklist on all attach paths (data-model.md `Skill.blacklisted`, `Skill.seeded`)
- [ ] T114 [US16] Implement admin skill queries in `src/features/skills/admin-queries.ts` with search, sort by name/student usage/vacancy usage/last updated, active-vs-blacklisted filter, and 10/page
- [ ] T115 [US16] Build `src/app/(admin)/admin/skills/page.tsx` with the list, filters, and blacklist/unblacklist confirmations (FR-044)

**Checkpoint**: Moderation keeps user-created tags safe everywhere.

---

## Phase 21: User Story 17 — Superadmin user, event, and vacancy management (Priority: P4)

**Goal**: Implement separate active/blocked user lists, search/filter, block/unblock, password-link issuance, permanent non-admin deletion with cascade, single-admin protections, and admin event/vacancy deletion.

**Independent Test**: Search/filter users, block with reason and unblock, confirm single-admin refusals, issue a link, permanently delete a non-admin with cascade, and delete events/vacancies as admin.

### Tests for User Story 17

- [ ] T116 [P] [US17] Write failing integration tests for search/filter, block reason limits, single-admin block/delete refusal, deletion cascade/storage cleanup, and admin event/vacancy deletion in `tests/integration/admin-users.test.ts`

### Implementation for User Story 17

- [ ] T117 [US17] Implement `blockUser`/`unblockUser` in `src/features/admin/actions.ts` for non-admin targets with required trimmed reason and audit (data-model.md `User.blockedAt`, `User.blockReason`)
- [ ] T118 [US17] Implement the user-deletion service in `src/features/admin/delete-user.ts`: collect storage keys, cascade DB deletes (profiles, experiences, skills, applications/attachments, tokens, memberships, created events with vacancies), audit in transaction, then best-effort Storage/Auth cleanup, refusing the single admin (FR-055, FR-060)
- [ ] T119 [US17] Implement `deleteUser`/`deleteEventAsAdmin`/`deleteVacancyAsAdmin` in `src/features/admin/actions.ts` reusing shared cascade services with confirmation and audit
- [ ] T120 [US17] Build `src/app/(admin)/admin/users/page.tsx` with active/blocked tabs, 10/page pagination, search by name/username/email/NIM/org level, role filter, block/unblock/delete controls, and copyable password links
- [ ] T121 [P] [US17] Build `src/app/(admin)/admin/events/page.tsx` and `src/app/(admin)/admin/vacancies/page.tsx` with search, 10/page, and confirmed delete actions

**Checkpoint**: The single admin has complete, protected platform authority.

---

## Phase 22: User Story 18 — Audit trail (Priority: P4)

**Goal**: Provide an append-only, Indonesian-readable audit log covering all sensitive decisions.

**Independent Test**: Perform each audited action and verify a newest-first, 10/page entry with actor/action/target/timestamp appears and cannot be edited or deleted.

### Tests for User Story 18

- [ ] T122 [P] [US18] Write failing integration tests asserting entries exist for every audited action type, that append-only UPDATE/DELETE is blocked, and that pagination is newest-first in `tests/integration/audit-log.test.ts`

### Implementation for User Story 18

- [ ] T123 [US18] Implement `src/features/admin/audit-queries.ts` for newest-first paginated reads and map internal action codes to Indonesian labels
- [ ] T124 [US18] Build `src/app/(admin)/admin/audit-log/page.tsx` with actor/action/target/time columns, 10/page, and no edit/delete affordances (FR-047)
- [ ] T125 [US18] Verify every mutating flow (US1–US17) emits its required audit entry in the same request/transaction and fix any gaps (contracts/actions.md "Audit Actions Emitted")

**Checkpoint**: All moderation and application decisions are accountable.

---

## Phase 23: Polish & Cross-Cutting Concerns

**Purpose**: Final quality gates across all stories.

- [ ] T126 [P] Complete an Indonesian copy audit across routes under `src/app/` and fix remaining English strings, locale dates/numbers, and WIB labels (SC-008)
- [ ] T127 [P] Add out-of-range and pagination coverage in `tests/integration/pagination.test.ts` for every collection list using `src/lib/domain/pagination.ts` (FR-059, SC-013)
- [ ] T128 [P] Add direct-invocation guard tests in `tests/integration/security-guards.test.ts` covering role, ownership, verification gate, block, single-admin, and file authorization in `src/features/*/actions.ts` and `src/app/api/files/` (FR-053, SC-012)
- [ ] T129 [P] Add tests in `tests/integration/file-delivery.test.ts` confirming no public Storage URLs or leaked internal errors exist, and that `src/lib/storage/index.ts` cleanup is best-effort logged (FR-050, FR-056)
- [ ] T130 [P] Add Playwright E2E coverage for critical flows: login throttle/block, password link set/reset, org verification/official, apply + download authz, review/interview, admin delete cascade in `tests/e2e/`
- [ ] T131 Run all `quickstart.md` validation scenarios and record pass/fail results
- [ ] T132 Run `npm run lint`, `npm run build`, `npm run test`, and `npm run test:e2e`; fix failures until all gates pass
- [ ] T133 [P] Update `README.md` with setup, env, seeding, CLI reset, and test commands consistent with `quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies.
- **Foundational (Phase 2)**: Depends on Setup; **blocks all user stories**.
- **User Stories (Phases 3–22)**: Depend on Foundational. Within the priority order they can be staffed in parallel only where noted below; else run sequentially (P1 → P2 → P3 → P4).
- **Polish (Phase 23)**: Depends on all targeted stories.

### User Story Dependencies

- **US1 (P1)** and **US2 (P1)**: US2's first-time flow needs a provisioned student (US1), but its token/CLI mechanics are independently testable with a seeded account.
- **US3 (P1)**, **US4 (P1)**, **US20 (P1)**: depend only on Foundational; US4 extends the US2 login action and US3 reuses US4's role routing, so sequence US2 → US4 → US3 for the smoothest path.
- **US5–US8 (P2)**: need student accounts/roles (US1, US4) and US19 for attachment/avatar delivery. US6 ranking is reused by US8; US7 creates applications consumed by US8 and US12.
- **US19 (P2)**: independent of US5–US8 but needed by US5 (avatars) and US12/US17 (attachments).
- **US9–US13 (P3)**: US10/US11/US12 depend on US9 (events); US12 depends on US7 (applications), US8 (the shared upcoming-interview read model in `interview.ts`), and US19 (downloads); US13 depends on US9–US12 read models.
- **US14–US18 (P4)**: US15 depends on US3's transitions; US16 depends on Foundational skills rules (and US5/US10 for links to exist); US17 depends on US2 (links), US9/US10 (deletion services), and US3; US18 validates audit coverage from all prior stories.

### Within Each User Story

Tests first (failing), then schemas/domain, then actions, then pages/components, then integration wiring. Models/migrations land in Foundational so story phases only add story-scoped logic.

### Parallel Opportunities

- Setup: T003–T007 can run in parallel after T002.
- Foundational: T011–T021 are file-disjoint and parallel; T022–T024 depend on T008–T013.
- Per story: every `[P]` test task can start alongside other stories' tests once their phase opens; story tasks touching distinct files (e.g., T077–T079 routes) run in parallel.
- Cross-story: US5, US6, US19 can proceed concurrently after Foundational/US1; US15, US16, US17 can proceed concurrently after their prerequisites; Polish T126–T130 and T133 are parallel.

---

## Parallel Example: User Story 19 (file delivery)

```bash
# After T076 authorization helper lands, launch all three read-only routes together:
Task: "Implement src/app/api/files/attachments/[attachmentId]/route.ts"
Task: "Implement src/app/api/applications/[applicationId]/download/route.ts"
Task: "Implement src/app/api/files/avatars/[userId]/route.ts"
```

## Parallel Example: Admin stories (P4)

```bash
# With shared transitions + deletion services ready, run these pages in parallel:
Task: "Build src/app/(admin)/admin/verifications/page.tsx and admin/organizations/page.tsx"
Task: "Build src/app/(admin)/admin/skills/page.tsx"
Task: "Build src/app/(admin)/admin/users/page.tsx with active/blocked tabs"
```

---

## Implementation Strategy

### MVP First (P1 stories)

1. Complete Phase 1 (Setup) and Phase 2 (Foundational).
2. Complete US1 → US2 → US4 → US3 → US20.
3. **STOP and VALIDATE**: run `quickstart.md` scenarios 1–3; confirm `npm run lint` and `npm run build` pass.
4. Demo the provisioning → password link → sign-in → organization verification flow.

### Incremental Delivery

1. Foundation ready → P1 auth/provisioning deliverable.
2. Add P2 (US5–US8, US19) → student portfolio, discovery, application, download deliverable.
3. Add P3 (US9–US13) → full organizer recruiting lifecycle.
4. Add P4 (US14–US18) → complete admin moderation and accountability.
5. Finish Polish gates; each increment keeps `lint`/`build` green and is independently demoable.

### Parallel Team Strategy

After Foundational and P1, split: Developer A on US5/US6, Developer B on US7/US8/US19, Developer C on US9–US11, then converge on US12/US13. Admin stories split across US14/US15, US16, US17, with US18 closing the loop.

---

## Notes

- `[P]` marks file-disjoint work; do not parallelize tasks that edit the same action module (e.g., multiple `src/features/admin/actions.ts` tasks) in the same window.
- Tests are part of the definition of done here because the plan mandates Vitest/Playwright (research D16); write them first and watch them fail.
- Every mutation returns the `ActionResult` envelope and re-validates server-side; actions never `redirect()` — return `data.redirectTo`.
- Cite `data-model.md` field constraints rather than restating them; never weaken a constraint in a task.
- Commit after each task or logical group; stop at each checkpoint to validate independently.
