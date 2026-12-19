# Phase 0 Research: Committee Recruitment Platform Rebuild

**Date**: 2026-12-17 | **Feature**: 001-committee-recruitment-platform

All Technical Context unknowns are resolved below. Decisions are binding for Phase 1 design and
implementation unless superseded by an accepted plan amendment.

---

## D1. Authentication backend: Supabase Auth with `@supabase/ssr`

- **Decision**: Use Supabase Auth (`auth.users`) for credentials and sessions through
  `@supabase/ssr` server/browser clients plus a server-only service-role admin client
  (`supabase.auth.admin.*`, `SUPABASE_SECRET_KEY`). Application `User` rows live in the public
  Prisma schema and store `authUserId` (unique FK-like reference to `auth.users.id`). Delete the
  existing custom HMAC-cookie/scrypt implementation (`lib/auth.ts`) and its login/registration
  actions. The single admin account is provisioned via `prisma/seed.ts` using
  `SEED_ADMIN_USERNAME`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD` environment variables (no
  public admin signup and no path may create another admin). Email addresses are used only as login
  identifiers and records; the app never sends email.
- **Rationale**: Constitution Principle IV mandates Supabase Auth via `@supabase/ssr`. Supabase Auth
  admin endpoints allow creating confirmed users without sending email (`email_confirm: true`,
  `createUser` does not send confirmation), setting passwords without email, and deleting auth
  identities. Disable public signups and all Supabase email templates in project configuration as
  defense-in-depth; the app never calls invite/magic-link/reset-email APIs.
- **Alternatives considered**: Keep custom scrypt/HMAC sessions (current scaffold) — violates the
  constitution and loses refresh-token/session lifecycle management. Use Supabase `signUp` for
  organizations — may send confirmation email, violating "no email verification/emails"; admin
  `createUser` with `email_confirm: true` avoids that. Use Supabase `generateLink({type:'recovery'})`
  for password links — would rely on Supabase-managed tokens/links; app-managed hashed tokens give
  exact 60-minute expiry, prior-link invalidation, copyable link display, and auditability without
  sending mail.

## D2. Username-or-email login for all roles with optional student email

- **Decision**: Normalize identifiers with `trim().toLowerCase()`. `User.username` is globally
  unique and normalized; `User.email` is nullable-unique and normalized. Every Supabase Auth user
  needs an email address for password grant, so each account has an internal auth email:
  - Organizations/admins: their real normalized email.
  - Students with a real email: their real normalized email.
  - Students without an email: deterministic synthetic address
    `nim-<lowercased-nim>@students.silk-ulm.invalid` (reserved `.invalid` TLD, undeliverable by
    design; no mail is ever sent).
  Login action (server): normalize identifier; look up `User` where `username = id OR email = id`;
  resolve `authEmail` (stored on `User`, distinct from public `User.email`); call
  `signInWithPassword({ email: authEmail, password })`. If the student adds/changes a login email
  from their profile, update `User.email`, `User.authEmail`, and the Supabase Auth email
  (`admin.updateUserById({ email, email_confirm: true })`) after uniqueness validation. If a student
  changes username, only `User.username` changes; NIM remains on `StudentProfile.nim`; `authEmail`
  stays unchanged.
- **Rationale**: Supabase password grant requires an email identifier; decoupling `authEmail` from
  the public/login identifier lets every role use one "Username/Email" field and lets students have
  no email initially. The `.invalid` domain guarantees accidental mail is impossible.
- **Alternatives considered**: Phone-based Supabase auth — no phone data. Custom password table —
  violates Supabase Auth mandate. Exposing synthetic email in UI — rejected; never shown to users.
  Using NIM-based real-looking domain — rejected to prevent accidental delivery.

## D3. Admin-issued password links, CLI admin reset, and first-time access

- **Decision**: `PasswordResetToken` table stores only `SHA-256(rawToken)` (raw 256-bit URL-safe
  random token never stored), `userId`, `issuedById`, `expiresAt = issuedAt + 1 hour`, `usedAt`,
  `invalidatedAt`. Issuing transaction: invalidate all prior unused/uninvalidated tokens for the
  user, insert new token row, write audit entry, return the raw token to the admin action exactly
  once so the UI can display a copyable absolute URL `/reset-password/<rawToken>`. Partial unique
  index enforces at most one active token per user. No email is sent. A web admin action may issue
  links only for active non-admin users. For the single admin account, `scripts/admin-reset-link.ts`
  (runnable by anyone with server access, e.g., a developer) creates the same single-use 1-hour
  token and prints the copyable link; no web UI generates admin password links.
- **Redemption**: public page posts new password + confirmation (strength: ≥8 chars, upper, lower,
  digit, matching confirmation) to a Server Action. Action validates token by hash: must exist,
  `usedAt IS NULL`, `invalidatedAt IS NULL`, `expiresAt > now`; atomically sets `usedAt = now` with
  a conditional update (`count === 1` ensures single use under concurrency); then calls Supabase
  Admin `updateUserById({ password })`; then signs the user in via password grant and returns
  `{ success: true, data: { role } }` for client redirect to the role dashboard. If auth update
  fails after consumption, no password change occurs and the user must request a new link. Invalid,
  expired, used, or invalidated tokens show an Indonesian error and make no change.
- **Rationale**: Matches FR-005/FR-006 and clarification (copyable link, no system email), keeps
  token material out of the database, and makes single-use and prior-invalidation atomic.
- **Alternatives considered**: Supabase recovery links — weaker control over display/copy,
  invalidation semantics, and no-email guarantees. Storing raw tokens — unnecessary risk. Deleting
  old tokens — harder to audit invalidation; soft invalidation is used.

## D4. Persistent login throttling and blocked-account enforcement

- **Decision**: Persist failed attempts in `LoginAttempt` keyed by `(identifier, ip)` with
  `failedCount`, `windowStartedAt`, `lockedUntil`. On login: derive client IP from
  `x-forwarded-for` first value then `x-real-ip` (Vercel sets these), resolve normalized identifier
  (even if no account exists, throttle the normalized identifier string to avoid enumeration
  differences). If `lockedUntil > now`, return Indonesian wait-time message without checking
  password. On failed credential check, increment in a short window (15 minutes); when the 5th
  failure is recorded set `lockedUntil = now + 15 minutes`; the 6th attempt within the window is
  refused with the wait message. Successful login clears attempts for that key. Block enforcement:
  login refuses blocked accounts (does not establish session) and shows the blocked message; the
  authenticated DAL (`getCurrentUser`) checks `blockedAt` on every request/page/action, signs the
  user out via Supabase, and redirects to `/login` with the stored reason message
  `Akun dinonaktifkan oleh administrator. Alasan: {reason}`.
- **Rationale**: Serverless has no durable in-memory state; Postgres gives atomic persistent
  throttling across invocations. Matches FR-010/FR-012 and SC-011.
- **Alternatives considered**: In-memory map — lost across cold starts/instances. Upstash/Redis —
  new external dependency not needed at this scale. Throttle only by identifier — spec requires
  identifier + client IP.

## D5. Next.js 16 conventions and Cache Components

- **Decision**: Use `src/proxy.ts` (Next 16 replacement for `middleware.ts`) with `@supabase/ssr`
  cookie refresh (`getAll`/`setAll`) and optimistic redirects: public paths are `/login`,
  `/register/organization`, `/reset-password/*`, `/templates/*`, Next internals/static assets; `/`
  redirects to login or role dashboard; unauthenticated visits to other paths redirect to `/login`;
  authenticated visits to auth pages redirect to role dashboard. Real authorization (role, ownership,
  verification gate, block) is enforced in DAL + Server Actions/pages, not in proxy. Because
  `cacheComponents: true` is enabled, session/DB reads happen at request time and session-dependent
  UI is wrapped in `<Suspense>` boundaries; no route segment `dynamic`/`revalidate` configs are
  used; no `use cache` on user-specific data. `next.config.ts` keeps existing flags and relies on
  direct-to-storage uploads so default Server Action body limit is sufficient; `bodySizeLimit` may
  be raised modestly only if CSV/JSON action forms require it.
- **Rationale**: Required by installed Next 16.4.5 and its bundled docs (proxy convention, async
  request APIs, Cache Components). Avoids build-time prerender errors from `cookies()`/`headers()`.
- **Alternatives considered**: Keeping `middleware.ts` — deprecated in Next 16. Disabling
  `cacheComponents` — would contradict existing project configuration without need.

## D6. Server Action contract and navigation

- **Decision**: Every Server Action returns `{ success: true; data: T } | { success: false; error: string }`
  with safe Indonesian messages; raw DB/Auth/Storage errors are mapped via `action-result.ts` and
  never forwarded. Actions do not call `redirect()` on success; they return `data` (including a
  `redirectTo` route when navigation is expected) and client forms navigate with `router.replace`
  or close dialogs and `router.refresh()`. Server Components/Pages still use `redirect()` for page
  guards. All actions re-validate with Zod; auth/role/ownership checks run server-side before any
  read/write. Mutating flows use `revalidatePath`/`revalidateTag` only where needed.
- **Rationale**: Constitution Principle III mandates the discriminated envelope; returning
  redirect targets keeps the contract intact while preserving SPA navigation. Existing legacy
  actions that call `redirect()` and return raw errors are replaced.
- **Alternatives considered**: Mixing `redirect()` with the envelope — violates the return contract
  and complicates `useActionState`. Throwing errors — leaks details and breaks contract.

## D7. Direct-to-private-Storage uploads for avatars, PDFs, and CSV rosters

- **Decision**: All binary uploads use a two-step signed upload ticket flow:
  1. Client calls a Server Action `createUploadTicket` with `{ purpose, filename, size, mimeType }`.
     Server checks auth/role/permissions for the purpose (avatar: own profile; attachment: applicant
     to an eligible open vacancy; roster: admin), enforces per-file limits (avatar image ≤5 MB;
     attachment PDF ≤10 MB; roster CSV reasonable size limit e.g. ≤10 MB), and returns a short-lived
     (e.g. 5 min) Supabase Storage signed upload URL + opaque `storageKey` under a user/purpose-scoped
     private path.
  2. Client uploads bytes directly to private Storage via `uploadToSignedUrl`. Then the consuming
     Server Action (`updateAvatar`, `submitApplication`, `runStudentSync`) receives storage keys,
     authorizes again, downloads/inspects the object server-side (size metadata + magic-byte
     verification: `%PDF-` for PDFs; JPEG/PNG/WebP/GIF signatures for images; UTF-8 CSV parse for
     roster), and only then commits DB records. On any failure or duplicate-application race, no DB
     record is saved and uploaded objects are removed best-effort. Orphaned unclaimed uploads are
     harmless private objects and can be cleaned by a maintenance/admin action if desired.
  Private buckets `avatars` and `application-attachments` (plus `rosters`), never public; DB stores
  storage key, original filename, MIME, size. Reads go through read-only authorized route handlers
  `/api/files/*` that fetch bytes server-side from Storage and set `Content-Disposition` with the
  original filename and `Cache-Control: private, no-store`. No public/signed object URL is exposed
  to browsers.
- **Rationale**: Vercel functions cap request bodies around 4.5 MB, below the spec's 10 MB PDF and
  5 MB avatar limits and unbounded multi-file totals. Direct-to-Storage bypasses that limit while
  keeping validation server-side. No local disk writes (Constitution VIII).
- **Alternatives considered**: Uploading through Server Actions with raised `bodySizeLimit` — fails
  on Vercel at the platform request limit for 10 MB files/multi-file totals. Public buckets/signed
  public URLs — violates private storage requirement. Trusting client MIME/extension — rejected;
  server inspects actual bytes.

## D8. Private file authorization and whole-application download

- **Decision**: Read-only route handlers:
  - `GET /api/files/attachments/[attachmentId]`: allow applicant, any organizer of owning event, or
    admin; otherwise 403; unauthenticated redirect to `/login`; missing attachment row or missing
    Storage object → 404. Streams bytes with original filename.
  - `GET /api/applications/[applicationId]/download`: same authorization; builds a ZIP of all
    attachments (streaming/in-memory with `fflate` or similar minimal dependency if needed; or
    sequential ZIP stream) with preserved filenames; 403/404 same semantics.
  - `GET /api/files/avatars/[userId]`: any authenticated user; unauthenticated redirects to login;
    missing avatar/object → 404 or fallback initials UI handles. Private/no-store cache headers.
  All handlers use the server-side Supabase client (service role after app authorization) to
  fetch private objects; no object URL reaches the client. Route handlers perform no mutations; the
  deviation from Principle III is documented in `plan.md` Complexity Tracking.
- **Rationale**: Exact FR-048/FR-050 status semantics, original filename preservation, and whole
  application delivery. Keeps Storage private.
- **Alternatives considered**: Server Action returning signed URLs — exposes bearer URLs and cannot
  return 403/404 on direct GET; whole-application multi-download is awkward. Public bucket URLs —
  forbidden.

## D9. CSV roster sync semantics

- **Decision**: Roster template headers: `nim,name,email,faculty,study_program,entry_year` (email
  and entry_year optional; example row included; static file under
  `public/templates/student-roster-template.csv`). Parse in memory (RFC 4180 quoting, UTF-8 BOM
  stripping, header-order tolerant by header names), reject unreadable/missing-header files
  entirely without changes (record failed sync run + audit). Per data row:
  - Required: `nim` (≤15, trimmed), `name` (≤255), `faculty` (≤100), `study_program` (≤100);
    optional `email` (valid format normalized), `entry_year` (integer 1900–2100).
  - Match existing student by NIM. New row: username = NIM normalized; check username conflict
    against any existing `User.username` (student/org/admin); check email uniqueness if provided;
    check duplicate NIM/email within this CSV for earlier accepted rows. Create Supabase auth user
    with synthetic auth email, no password, `email_confirm: true`; create `User` (role student,
    email if provided, authEmail synthetic) + `StudentProfile`; compensation deletes auth user if DB
    transaction fails.
  - Existing NIM: update `User.name` and `StudentProfile.faculty`, `study_program`, and
    `entry_year` when provided (blank entry_year leaves existing), `lastSyncedAt`; never modify
    username, email (and auth email), role, password, avatar, bio, skills, experiences,
    applications, or block state. If row email is present and belongs to a different account, skip
    as conflict; if it is a different unused email for an existing student, ignore it for updates
    (never overwrite) and process the row.
  - Conflicts (bad row, duplicate NIM/username/email against DB or earlier rows, malformed columns)
    skip that row with `{ rowNumber, reason }` and continue; other valid rows process. Never delete,
    block, or reset passwords of existing students absent from the file.
  - Record `StudentSyncRun` with actor, timestamps, counts (created/updated/skipped/failed), conflict
    JSON, filename; write audit entry in the same request. Sync history list paginated 10/page.
- **Rationale**: Matches FR-002 and clarifications; per-row isolation avoids a single bad row
  aborting the batch; no live college connection; handles existing students safely.
- **Alternatives considered**: All-or-nothing transaction — violates requirement that valid rows
  still process. Updating email/username from roster — violates "never overwrite". External CSV
  library — in-house parser is small and testable, avoids dependency.

## D10. Recommendation, official-sorting, and matching rules

- **Decision**: All matching uses only non-blacklisted skill tags attached to the student
  (`UserSkill`) and non-blacklisted required skill tags attached to vacancy (`VacancySkill` → `Skill`).
  - A vacancy's `requiredCount = number of required non-blacklisted skill tags`; `matchedCount = count of
    required tags present in viewer's non-blacklisted skill tags`.
  - Explore recommendation: `recommended = requiredCount > 0 && matchedCount / requiredCount >= 0.5`.
  - Explore ordering comparator: recommended (desc) → event official (desc) → stable deterministic
    tie-breaker (`Vacancy.createdAt` desc, then `Vacancy.id` asc). Filters: status OPEN; case-
    insensitive substring on division or event name; selected skill filters AND-combined (vacancy
    must require every selected skill); optional `officialOnly`; event official derived from creator
    organization's current `official && verificationStatus === 'verified'`.
  - Dashboard recommendations: OPEN vacancies not already applied to by the student, sharing ≥1
    non-blacklisted skill tag; sorted matchedCount desc → event official desc → `createdAt` desc → `id` asc;
    limit 5. No skills → prompt to complete skills.
  - Card shows event, organizer (creator preferred; else first owner, then first manager ordered by
    organizer creation/id), required skills with viewer-owned highlights, `matchedCount/requiredCount`,
    official badge, and "tidak ada skill khusus yang dibutuhkan" when requiredCount is 0.
  Matching is computed server-side (query candidates with skills/organizers, compute and sort in
  domain code, then slice requested page) so filters/sort are consistent before pagination.
- **Rationale**: Matches clarification Session 2026-12-16 and FR-028/FR-029/FR-034; deriving
  official at read time ensures immediate effect of grant/revoke/rejection.
- **Alternatives considered**: Storing `Event.isOfficial` — forbidden legacy dead pattern and stale
  on org changes. Ranking recommend by matched count in explore — not specified; deterministic
  tie-breaker retained. Sorting only in DB with raw SQL — derived official join and tier math are
  clearer in a shared tested comparator; dataset small enough for server-side sort.

## D11. Official status, verification, and unified rejection transitions

- **Decision**: `OrganizationProfile.verificationStatus` starts `pending`. Approve: `verified`,
  `verifiedAt = now`. Reject (from any path): `rejected`, `verifiedAt = null`, `official = false`,
  account retained; no deletion. Official grant/revoke allowed only when `verified` (server checks);
  grant sets `official = true`, revoke `false`; rejection/any leave from verified clears official.
  Org profile edit: if `rejected` → status becomes `pending` (official stays false, verifiedAt null);
  if `verified` keep `verified` and `official` as-is; if `pending` stays `pending`. Org cannot change
  username/email; edit fields name, avatar, level, description. Every decision writes audit in same
  transaction. Event official derived from creator org's `official && verified`, never stored on
  Event.
- **Rationale**: FR-041–FR-043, FR-018, clarifications; single transition domain service reused by
  dashboard queue, verifications page, and organizations page.
- **Alternatives considered**: Separate reject semantics per page — explicitly forbidden. Storing
  event official flag — explicitly forbidden.

## D12. Interview state machine and date/timezone handling

- **Decision**: `VacancyApplication` fields: `status`, `interviewScheduledAt` (UTC timestamptz),
  `interviewTimezone` (IANA name, default `Asia/Jakarta`), `interviewFormat` (`online`|`offline`),
  `interviewLocation` (≤2083 chars). Validation in shared domain + Zod: when submitted status is
  `interviewing`, all three of schedule, timezone (valid IANA), format, and non-empty location are
  required (errors Indonesian per field); when status is any other value, clear schedule, timezone,
  format, location. Organizer saves optional feedback any status; no transition restrictions. Time
  input is wall-clock in the chosen timezone, converted to UTC by `src/lib/datetime.ts` using
  `Intl.DateTimeFormat` offset math; display uses `Intl.DateTimeFormat('id-ID', { timeZone, ... })`
  and includes explicit timezone label (default WIB/`Asia/Jakarta`). Location rendered as clickable
  link only if `new URL(value)` parses with http/https, else plain text. Upcoming interviews helper:
  status `interviewing`, `interviewScheduledAt > now`, order scheduledAt asc, then id asc; max 5;
  used identically by student and organizer dashboards.
- **Rationale**: FR-037/FR-038 and SC-010; no extra date library needed.
- **Alternatives considered**: Storing wall time strings without timezone — ambiguous for ordering
  "future"; adding date-fns-tz/luxon — unnecessary for a small helper.

## D13. Persistence, constraints, cascades, and file cleanup

- **Decision**: Prisma schema + committed migrations create all models. Enforce via DB indexes and
  constraints (migration SQL where Prisma syntax is insufficient): unique normalized username
  (`lower(username)` already stored lowercase and unique), unique normalized email where non-null
  (Postgres unique allows multiple NULLs), unique NIM, unique `(userId)` on student/organization
  profiles, unique `(vacancyId, applicantId)` application, unique `(eventId, userId)` organizer,
  partial unique one creator per event (`WHERE role='creator'`), unique normalized skill name,
  partial unique one active password token per user, unique storageKey. Cascades in Prisma:
  user→profiles/experiences/userSkills/applications/passwordTokens/createdEvents(Event.createdById)/
  eventOrganizers cascade; event→vacancies→applications→attachments and eventOrganizers/vacancySkills
  cascade; skill→userSkills/vacancySkills cascade; audit actor FK `SetNull` while storing actorName
  snapshot. Storage cleanup: domain services collect all attachment/avatar storage keys affected by
  a DB delete (including applications under deleted events/vacancies/users and events created by a
  deleted user) before/after the DB transaction, delete DB rows transactionally with audit entry,
  then delete Storage objects best-effort (log failures; DB is source of truth). Upload actions
  compensate Storage on failed DB commit. Supabase Auth user deletion after successful DB deletion
  is best-effort; orphaned auth identity cannot pass DAL lookup.
  Prisma client runtime uses pooled `DATABASE_URL`; migrations use `DIRECT_URL`; both declared in
  `prisma/schema.prisma`.
- **Rationale**: FR-054/FR-055/SC-014 and Constitution V/VIII. DB cascades guarantee integrity;
  Storage cleanup is coordinated because Storage is not transactional with Postgres.
- **Alternatives considered**: Soft deletes — spec requires permanent delete with cascade. DB
  triggers to delete Storage — not feasible across Supabase schemas/extensions. Route-handler-only
  cascading — fragile; DB FKs are primary.

## D14. Admin superadmin protections, user lifecycle, and audit log

- **Decision**: Admin actions authorize actor role `admin` server-side; exactly one admin account
  exists (seeded from env), and no UI/action may create another. Block/delete/password-link actions
  refuse the single admin target, even if forged; lists render the admin without action controls.
  Active and blocked user lists are separate queries; block requires reason 1–255 chars trimmed;
  block/unblock only set/clear `blockedAt`/`blockReason` without touching other data. Permanent
  delete of non-admin: collect storage keys (avatar + all applications' attachments of target and
  events they created), delete target `User` row in transaction (DB cascades), audit entry in same
  transaction, then remove Storage objects and delete Supabase auth user. Web password-link issuance
  for active non-admin users invalidates prior tokens, creates 1h token, audits; admin link is CLI
  only. Skill tags are free-form (no create/edit/approve/reject admin CRUD); admin management lists
  tags with usage counts and supports blacklist/unblacklist. Blacklisting sets `blacklisted=true`,
  removes all `UserSkill`/`VacancySkill` links, and blocks future use; unblacklisting sets
  `blacklisted=false` (does not restore removed links, but seeded tags reappear as suggestions
  immediately). Seed common skill tags at deployment (`seeded=true`). Audit log append-only: no
  update/delete actions/UI; optional DB trigger revoking UPDATE/DELETE on `audit_log_entries` for
  app role if supported; entries list newest first paginated 10 with Indonesian action labels
  derived from internal English action codes, actor, target, timestamp, metadata summary.
- **Rationale**: FR-040–FR-047, FR-060, SC-012/SC-014; accountability requirement.
- **Alternatives considered**: Deleting admins with confirmation — forbidden. Single audit table
  with only latest state — loses trail. Client-side audit writes — bypassable; all writes happen in
  the same server transaction as the mutation.

## D15. Pagination, listing, and copy conventions

- **Decision**: `src/lib/domain/pagination.ts` exports `PAGE_SIZE = 10`, `parsePageParam(searchParam)`
  (defaults 1, invalid/non-positive → 1), and page metadata. Every collection query uses `skip/take`
  with total count; page numbers beyond last clamp to last page when total > 0 (or page 1 empty
  when total = 0), never error. Fixed top-5 dashboards/queues and 5-result team search use explicit
  `take: 5`; team search requires ≥2 chars. Search/query parameters are GET search params on list
  pages; page controls preserve filters. All user-facing strings are centralized Indonesian copy
  (constants/messages per feature or shared `id-ID` labels), including status labels Menunggu/
  Wawancara/Diterima/Ditolak, login recovery text "Lupa kata sandi? Hubungi admin.", and blocked
  message. Dates/numbers formatted with `Intl` `id-ID`; code, action codes, and logs English.
- **Rationale**: FR-051/FR-052/FR-059 and SC-008/SC-013.
- **Alternatives considered**: Client-side pagination — forbidden by FR-059 and legacy scaling issue.
  English fallback copy — violates Indonesian-first requirement.

## D16. Testing and quality gates

- **Decision**: Vitest unit tests cover pure domain logic (`recommendation`, `interview`, `skills`
  normalization, `csv` parsing, `datetime`, pagination); integration tests against a test Postgres/
  Supabase project cover auth/throttle/guards/sync/cascades/audit; Playwright covers critical E2E
  flows. `npm run lint` and `npm run build` must pass locally before merge; scripts run via
  `npm run`. New npm scripts: `test`, `test:e2e`, `db:migrate`, `db:generate`, `db:seed`.
- **Rationale**: Constitution Definition of Done and spec testability; catches high-risk server
  rules (official sort, cascade, file authz) automatically.
- **Alternatives considered**: Manual-only testing — insufficient for concurrency/authz invariants.
  Heavy test infra — Vitest + Playwright minimal additions.

## D17. Skill tags, suggestion threshold, seeding, and blacklisting

- **Decision**: `Skill` has normalized unique `name` (≤50), `blacklisted` boolean, and `seeded`
  boolean; no status enum or approval queue. Any student may attach any non-blacklisted tag to their
  profile; any event organizer may attach any non-blacklisted tag to vacancy requirements; unknown
  names create a new tag normalized/deduped case-insensitively. Suggestion search returns up to 10
  non-blacklisted tags matching the typed substring where `seeded = true` OR the tag is attached to
  at least 3 distinct users across `UserSkill` and `VacancySkill` combined (organizer-attached
  vacancy tags count). Common tags are seeded at deployment with `seeded = true` so suggestions are
  non-empty. Admin blacklisting removes all links and blocks future use; unblacklisting allows
  future use and makes a seeded tag reappear as a suggestion immediately without restoring removed
  links. Only students hold `UserSkill`; organizations/admins have neither skills nor experiences.
- **Rationale**: Matches spec clarification (Fiverr-like free-form tags, no approval queue,
  3-user threshold including organizer tags, seeded common tags, blacklist moderation).
- **Alternatives considered**: Approval/pending skill queue — removed per spec. Separate tag-count
  counters — derived distinct-user count is simple at this scale and avoids denormalized drift.
  Hard delete of blacklisted tags — loses moderation history and unblacklist capability.
