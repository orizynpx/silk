# Interface Contract: Server Actions

**Feature**: 001-committee-recruitment-platform | **Date**: 2026-12-17

## Global Contract

Every Server Action module declares `"use server"` at module top, validates with Zod on the server,
authorizes using the DAL (`requireUser`, `requireRole`, `requireVerifiedOrganizerOrStudent`,
ownership checks) before any DB/Storage access, maps all failures to safe Indonesian strings, and
returns:

```ts
type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string }
```

- Actions never throw raw DB/Auth/Storage errors and never return stack traces, SQL, or internal
  error codes.
- Actions do not call `redirect()`; when navigation is needed, `data.redirectTo` is returned and the
  client navigates. Pages/components handle guard redirects.
- Mutations write audit entries in the same DB transaction where required.
- All actions re-check blocked state; blocked actors are signed out and receive the blocked message.
- Inputs from `FormData` are extracted and parsed with the feature's Zod schema; file bytes are
  never trusted from client MIME/extension.
- Client forms use React Hook Form + Zod resolver with the same schemas; client validation is never
  the security boundary.

Common error strings (Indonesian, centralized): validation messages per field, `"Kamu belum masuk."`,
`"Akses ditolak."`, `"Data tidak ditemukan."`, `"Terjadi kesalahan. Silakan coba lagi."`,
`"Akun dinonaktifkan oleh administrator. Alasan: {reason}"`, throttle message
`"Terlalu banyak percobaan masuk. Coba lagi dalam {wait}."`.

## Auth Actions (`src/features/auth/actions.ts`)

| Action | Auth | Input (Zod) | Success data | Key errors / rules |
|--------|------|-------------|--------------|--------------------|
| `login` | public | `identifier` (trimmed string), `password` (string) | `{ redirectTo: string }` (`/student/dashboard`, `/organizer`, `/admin`) | Normalize identifier; throttle per identifier+IP after 5 failures/15 min lockout; resolve username/email → `authEmail`; Supabase password grant; blocked → blocked message no session; unknown role → 403 page/error; sets `@supabase/ssr` session cookies |
| `registerOrganization` | public | `name` ≤255, `username` normalized unique, `email` normalized unique, `password` strength (≥8, upper/lower/digit), `confirmPassword` matches, `level` enum, `description` optional | `{ redirectTo: "/organizer" }` | Create auth user (`email_confirm: true`, no emails) + User + OrganizationProfile pending atomically with compensation; duplicate username/email messages; signs in immediately |
| `setPasswordFromToken` | public token | `token`, `password`, `confirmPassword` | `{ redirectTo: role dashboard }` | Token hash valid/unused/uninvalidated/unexpired; atomic consume; admin update password; sign in; expired/invalid/used/invalidated → Indonesian error no change |
| `changePassword` | signed-in | `currentPassword`, `newPassword`, `confirmPassword` | `null` | Verify current password (throwaway credential client) + update via Supabase Auth; strength rules; wrong current fails |
| `logout` | signed-in or public | — | server-side `redirect("/login")` (error result only on failure) | Supabase signOut clears session; redirecting inside the action avoids re-rendering the protected page without a session |

### Admin password reset CLI (not a Server Action)

`scripts/admin-reset-link.ts` is run from the server by whoever has server access (e.g., a
developer). It targets the single admin account only, invalidates prior unused admin tokens,
creates a 1-hour single-use token in `PasswordResetToken` (same hashing/partial-unique rules as web
issuance), writes `password_link.issued` audit metadata noting CLI/system, and prints a copyable
absolute `/reset-password/<token>` URL. No web action issues a link for the admin account.

## Student & Profile Actions (`src/features/students/actions.ts`, `src/features/organizations/actions.ts`)

| Action | Auth | Input | Success data | Rules |
|--------|------|-------|--------------|-------|
| `runStudentSync` | admin | `{ storageKey, fileName }` from roster upload ticket | `{ runId, created, updated, skipped, failed, conflicts: {rowNumber, reason}[] }` | Validate CSV bytes/headers; per-row create/update/skip; never overwrite username/email/role/password/avatar/bio/skills/experiences/applications/block; no deletes; record StudentSyncRun + audit in same request |
| `updateStudentProfile` | student owner | avatar storage key optional, bio, entryYear (1900–2100 or null), username normalized unique, email optional normalized unique | `null` | Verify NIM/name/faculty/program unchanged (read-only); sync Supabase auth email + `authEmail` when email changes; avatar byte-validated ≤5 MB; username uniqueness; NIM remains academic id |
| `updateAvatar` | signed-in any role | `{ storageKey }` | `{ avatarUrl: "/api/files/avatars/{id}" }` | Validate actual image bytes/types ≤5 MB; update `avatarStorageKey`; delete old object best-effort |
| `createExperience` / `updateExperience` / `deleteExperience` | student owner only | `experienceId?`, `title` ≤100, `description` required | created/updated/null | Organizations/admins have no experiences; other user's attempt refused server-side |
| `updateOrganizationProfile` | organization owner | `name`, `level`, `description?`, optional avatar storage key | `null` | Rejected → pending (official false, verifiedAt null); verified → keeps verified/official; pending stays; cannot change username/email |

## Skill Tag Actions (`src/features/skills/actions.ts`, public shared entry)

| Action | Auth | Input | Success data | Rules |
|--------|------|-------|--------------|-------|
| `searchSkillTags` | signed-in | `query` (≥1 char) | `{ id, name }[]` max 10 | Non-blacklisted tags matching substring case-insensitively, where `seeded = true` OR used by ≥3 distinct users across `UserSkill` (student profiles) and `VacancySkill` (vacancy requirements) |
| `addUserSkill` | student owner | `{ skillId? } \\| { name? }` (name ≤50 trimmed) | `{ id, name }` | Student-only; normalize/dedupe by `normalizedName`; unknown name creates new `Skill`; attach `UserSkill` idempotently; blacklisted tags refused server-side |
| `removeUserSkill` | student owner | `skillId` | `null` | Detach link |

Skill tags are free-form with no approval or suggestion queue. The same shared tag input is used in
vacancy create/edit where any event organizer can attach any non-blacklisted tag (existing or new);
organizer-attached vacancy tags count toward the 3-distinct-user suggestion threshold. No web action
creates or edits admin/seeded tags.

## Event & Team Actions (`src/features/events/actions.ts`)

| Action | Auth | Input | Success data | Rules |
|--------|------|-------|--------------|-------|
| `createEvent` | verified organization or student | `{ name≤255, description, eventDate }` | `{ eventId, redirectTo }` | Date today+ in Asia/Jakarta; atomic create + EventOrganizer creator; org pending/rejected refused; official derived not stored |
| `updateEvent` | event creator/owner | `{ eventId, name, description, eventDate }` | `null` | Manager refused; past date refused; creator org verification gate |
| `deleteEvent` | any event organizer or admin | `{ eventId, confirmation }` | `{ redirectTo }` | Confirm; cascade DB + collect/delete attachment objects; audit; unauthorized 403/refusal |
| `searchTeamCandidates` | event creator/owner | `{ eventId, query }` ≥2 chars | candidates max 5 `{ id, name, role, nim? }` | Exclude current team, admins; match name or student NIM; student/organization accounts |
| `addTeamMember` | event creator/owner | `{ eventId, userId, role: "owner"\\|"manager" }` | `null` | Direct add; no duplicate membership; target must be student/organization non-member |
| `removeTeamMember` | event creator/owner | `{ eventId, userId }` | `null` | Never creator; never self; requester must be creator/owner |
| `changeTeamMemberRole` | event creator/owner | `{ eventId, userId, role: "owner"\\|"manager" }` | `null` | Creator role immutable; only owner⇄manager; non-creator target |

## Vacancy & Discovery Actions (`src/features/vacancies/actions.ts`)

| Action | Auth | Input | Success data | Rules |
|--------|------|-------|--------------|-------|
| `createVacancy` | any event organizer | `{ eventId, division≤50, description, status, skillTags: string[] }` | `{ vacancyId }` | Verification gate (students exempt); create-or-attach normalized non-blacklisted tags (free-form allowed); replace wholesale on edit |
| `updateVacancy` | any event organizer | `{ vacancyId, division, description, status, skillTags }` | `null` | Replace required-skill set wholesale with non-blacklisted tags; blacklisted refused; closed editable |
| `deleteVacancy` | any owning-event organizer or admin | `{ vacancyId, confirmation }` | `{ redirectTo }` | Cascade applications/attachments + storage cleanup; audit |
| Explore/detail | page-level read queries | — | — | Server-side filters/sort/pagination; used by student pages only (org admin? not required) |

## Application Actions (`src/features/applications/actions.ts`, `src/features/files/actions.ts`)

| Action | Auth | Input | Success data | Rules |
|--------|------|-------|--------------|-------|
| `createUploadTicket` | signed-in per purpose | `{ purpose: "avatar"\\|"application_attachment"\\|"student_roster", filename, size, mimeType }` | `{ storageKey, uploadUrl, token? }` | Purpose authorization; metadata pre-checks (avatar image ≤5 MB; PDF ≤10 MB; roster CSV for admin); short-lived signed upload URL; private path scoped to actor/purpose |
| `submitApplication` | student | `{ vacancyId, attachments: { storageKey, originalFilename, size, mimeType }[] }` | `{ applicationId }` | ≥1 file; verify each object exists, size ≤10 MB, magic bytes `%PDF-`; vacancy OPEN; event date ≥ today; not organizer; DB unique race → `"Kamu sudah melamar lowongan ini"`; on failure/race remove uploaded objects and save nothing; create application pending + attachments transaction; audit not required for applying |
| `updateApplicationEvaluation` | any organizer of owning event | `{ applicationId, status, feedback?, interviewScheduledAt?, interviewTimezone?, interviewFormat?, interviewLocation? }` | `null` | No transition restrictions; interviewing requires schedule+timezone+format+location; leaving interviewing clears fields; feedback visible; audit previous/new status + feedbackPresence in same tx |
| `getAttachmentDownloadUrl` | applicant/owning organizer/admin | `{ attachmentId }` | `{ downloadUrl: "/api/files/attachments/{id}" }` | Used only if UI uses link; HTTP route also enforces authz; 404 equivalent error if missing |
| `getApplicationDownloadPath` | same | `{ applicationId }` | `{ downloadUrl }` | Whole application ZIP route |

## Admin Actions (`src/features/admin/actions.ts`)

| Action | Auth | Input | Success data | Rules |
|--------|------|-------|--------------|-------|
| `approveOrganization` / `rejectOrganization` | admin | `{ organizationId }` | `null` | Unified transitions; reject retains account, clears verifiedAt/official; audit; shared by dashboard, verifications, organizations pages |
| `setOrganizationOfficial` | admin | `{ organizationId, official: boolean }` | `null` | Only verified; grant/revoke; audit |
| `blacklistSkillTag` / `unblacklistSkillTag` | admin | `{ skillId, confirmation? }` | `null` | Blacklist sets `blacklisted=true`, removes all `UserSkill`/`VacancySkill` links, blocks future use; unblacklist sets `blacklisted=false` (does not restore removed links, but seeded tag reappears as a suggestion immediately); audit each |
| `blockUser` | admin | `{ userId, reason≤255 }` | `null` | Target active non-admin only (single admin refused); reason required trimmed; sets blockedAt/reason; audit; user data untouched |
| `unblockUser` | admin | `{ userId }` | `null` | Target non-admin blocked user; clears blockedAt/reason; audit |
| `issuePasswordResetLink` | admin | `{ userId }` | `{ url }` (copyable absolute link, no email) | Target active non-admin (student/organization) only; single admin target refused (CLI only); invalidate prior active tokens; token 1h; audit; raw token returned once |
| `deleteUser` | admin | `{ userId, confirmation }` | `{ redirectTo }` | Refuse single admin target; non-admin only; collect storage keys; DB cascade + audit in tx; delete Storage objects and Supabase auth user best-effort |
| `deleteEventAsAdmin` / `deleteVacancyAsAdmin` | admin | `{ id, confirmation }` | null/`redirectTo` | Reuse organizer cascade+audit services |
| Read queries for admin lists/queues/audit | admin | search/filter/sort/page | paginated DTOs | Server-side pagination 10; fixed queues oldest 5; audit newest 10 |

## Audit Actions Emitted (internal English codes)

`organization.approved`, `organization.rejected`, `organization.official_granted`,
`organization.official_revoked`, `skill.blacklisted`, `skill.unblacklisted`,
`user.blocked`, `user.unblocked`, `user.deleted`, `event.deleted`, `vacancy.deleted`,
`password_link.issued` (web and CLI), `student_sync.completed`,
`application.updated` (metadata includes `previousStatus`, `newStatus`, `feedbackPresence: boolean`).
All entries include actor id/name snapshot, target type/id, timestamp, and relevant metadata; the
audit log UI maps these codes to Indonesian labels.
