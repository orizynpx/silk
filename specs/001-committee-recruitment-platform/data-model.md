# Phase 1 Data Model: Committee Recruitment Platform Rebuild

**Feature**: 001-committee-recruitment-platform | **Date**: 2026-12-17

All tables live in the Postgres `public` schema managed by Prisma. Credentials/sessions live in
Supabase Auth (`auth.users`) and are referenced by `User.authUserId` (no cross-schema FK; service
compensation keeps them in sync). Normalized means `trim().toLowerCase()`. All timestamps are UTC
`timestamptz`; `Event.eventDate` is date-only (`@db.Date`). IDs are UUIDs. Exactly one `User` with
role `admin` exists throughout the app; it is created by `prisma/seed.ts` from environment-provided
username, email, and password and no UI/action creates admins. Email addresses are used only as
login identifiers and information records; the system sends no email.

## Enums

| Enum | Values |
|------|--------|
| `Role` | `student`, `organization`, `admin` |
| `OrganizationLevel` | `study_program`, `faculty`, `university` |
| `VerificationStatus` | `pending`, `verified`, `rejected` |
| `EventOrganizerRole` | `creator`, `owner`, `manager` |
| `VacancyStatus` | `OPEN`, `CLOSED` |
| `ApplicationStatus` | `pending`, `interviewing`, `accepted`, `rejected` |
| `InterviewFormat` | `online`, `offline` |

## Entities and Fields

### User
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | App account id (portfolio URL uses this or username/NIM) |
| `authUserId` | UUID/String unique, not null | Supabase Auth user id |
| `name` | String ≤255, required | Students' name updated by roster sync; org name editable; admin name editable by self |
| `username` | String, unique, normalized, required | Global unique; students initially NIM, students may change; orgs/admins fixed |
| `email` | String, unique, nullable, normalized | Public/login email and record only (never used to send mail); required for organizations/admins; nullable for students without email |
| `authEmail` | String, unique, required, normalized | Internal identifier used with Supabase password grant (real email or `nim-<nim>@students.silk-ulm.invalid`) |
| `role` | `Role`, required | Fixed at creation; unknown role handling returns 403 |
| `avatarStorageKey` | String, nullable | Private Storage key in `avatars` bucket; nullable for initials fallback |
| `blockedAt` | DateTime, nullable | Set on block; cleared on unblock |
| `blockReason` | String ≤255, nullable | Required when blocked; cleared on unblock |
| `createdAt`, `updatedAt` | DateTime | |

Validation: username non-empty trimmed/lowercased; email format when present; name ≤255; password is
never stored in app DB (Supabase Auth only). Blocking does not delete or alter events/applications/
files. Admin accounts cannot be blocked/deleted by anyone (including self).

### StudentProfile (1 per student)
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `userId` | UUID FK User unique, onDelete Cascade | |
| `nim` | String ≤15, unique, required | Academic identifier; read-only for student; immutable via profile edit |
| `faculty` | String ≤100, required | Read-only for student |
| `studyProgram` | String ≤100, required | Read-only for student |
| `entryYear` | Int, nullable, 1900–2100 | Editable by student; populated from roster when provided |
| `bio` | Text, nullable | Editable by student |
| `lastSyncedAt` | DateTime, nullable | Updated on roster sync create/update |
| `createdAt`, `updatedAt` | DateTime | |

### OrganizationProfile (1 per organization)
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `userId` | UUID FK User unique, onDelete Cascade | |
| `level` | `OrganizationLevel`, required | Labels: Himpunan Prodi / BEM-DPM Fakultas / UKM-Ormawa Universitas |
| `description` | Text, nullable | Editable |
| `verificationStatus` | `VerificationStatus`, default `pending` | Admin-driven; profile edit transitions per rules |
| `verifiedAt` | DateTime, nullable | Set on approve; cleared on reject |
| `official` | Boolean, default false | Only true while `verificationStatus = verified`; cleared on reject/leave verified |
| `createdAt`, `updatedAt` | DateTime | |

State transitions (domain service reused everywhere):
- create → `pending`, `verifiedAt=null`, `official=false`
- approve: pending/rejected? (admin action from pending/rejected list; defined for pending and allowed
  only where action exposed) → `verified`, `verifiedAt=now`; official unchanged only if already
  verified (normally false).
- reject (any path): → `rejected`, `verifiedAt=null`, `official=false`; account retained; handler
  never deletes.
- profile edit: `rejected` → `pending` (verifiedAt null, official false); `verified` → stays
  `verified` and preserves official; `pending` → stays `pending`.
- grant official: allowed only when `verified` → `official=true`.
- revoke official: allowed only when `verified` → `official=false`.
- DB check constraint: `official = true` implies `verificationStatus = 'verified'` (added in migration).

### StudentSyncRun
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `actorId` | UUID FK User, onDelete SetNull | Admin actor snapshot also stored |
| `actorName` | String | Snapshot |
| `fileName` | String, nullable | Uploaded name |
| `startedAt`, `completedAt` | DateTime | |
| `createdCount`, `updatedCount`, `skippedCount`, `failedCount` | Int | Summary counts |
| `conflicts` | Json | Array of `{ rowNumber: number, reason: string }` (Indonesian reasons) |
| `createdAt` | DateTime | |

Sync history list paginated 10 newest first. Each run writes an audit entry.

### Experience
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `userId` | UUID FK User, onDelete Cascade | Student owner only (`User.role = student`); only owner may mutate |
| `title` | String ≤100, required | |
| `description` | Text, required | |
| `createdAt`, `updatedAt` | DateTime | |

Organizations and admins have no experiences; server/domain code enforces the student-owner rule.

### Skill
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `name` | String ≤50, required, trimmed display name | |
| `normalizedName` | String ≤50, unique, required | `trim().toLowerCase()`; uniqueness enforced here |
| `blacklisted` | Boolean, default false | Admin-moderated (e.g., NSFW); hidden/refused everywhere |
| `seeded` | Boolean, default false | Common tag seeded at deployment; always eligible as suggestion |
| `createdAt`, `updatedAt` | DateTime | |

Rules: no approval/suggestion queue. Any signed-in user at a skill tag input may attach any
non-blacklisted tag; unknown names create a new `Skill` row (normalized, ≤50, deduped against
existing rows). Suggestions are non-blacklisted tags where `seeded = true` OR used by at least 3
distinct users across `UserSkill` (student profiles) and `VacancySkill` (vacancy requirements);
organizer-attached vacancy tags count toward the 3-user threshold. Only students hold `UserSkill`
rows. Blacklisting sets `blacklisted = true`, deletes all `UserSkill`/`VacancySkill` links for that
skill, and blocks any future attachment/creation; unblacklisting sets `blacklisted = false` (does
not restore removed links, but a seeded tag reappears as a suggestion immediately). Last-updated
ordering uses `updatedAt`. Common tags are seeded at deployment.

### UserSkill
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `userId` | UUID FK User onDelete Cascade | Student only (`User.role = student`) |
| `skillId` | UUID FK Skill onDelete Cascade | Must reference non-blacklisted skill |
| `createdAt` | DateTime | |
| — | Unique `(userId, skillId)` | Re-add is idempotent no-op |

Only students hold skills; organizations and admins have none. Blacklisted tags are never shown or
attachable.

### Event
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `name` | String ≤255, required | |
| `description` | Text, required | |
| `eventDate` | Date (day only), required | Must be >= today on create/edit |
| `createdById` | UUID FK User, onDelete Cascade | Event creator; deleting creator user deletes event |
| `createdAt`, `updatedAt` | DateTime | |

Official is **not stored**. Derived: `event.createdBy.organizationProfile.verificationStatus === 'verified' && organizationProfile.official === true`. Student-created events are never official. Event date validation uses server current date in `Asia/Jakarta` (Indonesian today) so "today" is unambiguous; stored date-only.

### EventOrganizer
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `eventId` | UUID FK Event onDelete Cascade | |
| `userId` | UUID FK User onDelete Cascade | |
| `role` | `EventOrganizerRole` | Creation atomically inserts creator; unique `(eventId, userId)`; partial unique index one `creator` per event |
| `createdAt` | DateTime | tie-break ordering |

Permissions: creator/owner edit event; any organizer (creator/owner/manager) delete event, create/
edit/delete vacancies, view/evaluate applications, view team; creator/owner manage team and roles.
Creator cannot be removed/role-changed; nobody removes self. Student accounts are treated as verified
organizers; pending/rejected organizations blocked server-side and redirected with Indonesian
explanation. Organizer display on cards: creator preferred, else earliest owner, else earliest
manager/organizer.

### Vacancy
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `eventId` | UUID FK Event onDelete Cascade | |
| `division` | String ≤50, required | |
| `description` | Text, required | |
| `status` | `VacancyStatus`, default `OPEN` | Closed hidden from explore/recommendations; detail shows closed |
| `createdAt`, `updatedAt` | DateTime | deterministic tie-break |

### VacancySkill (required skills)
| Field | Type / Constraint |
|-------|-------------------|
| `id` | UUID PK |
| `vacancyId` | UUID FK Vacancy onDelete Cascade |
| `skillId` | UUID FK Skill onDelete Cascade |
| — | Unique `(vacancyId, skillId)` |

Editing a vacancy replaces its `VacancySkill` set wholesale. Any non-blacklisted skill tag may be
attached by any event organizer (unknown names create a new normalized tag; organizer-attached tags
count toward the 3-distinct-user suggestion threshold). Empty set shows "tidak ada skill khusus yang
dibutuhkan" and recommendation rule requires ≥1 skill.

### VacancyApplication
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `vacancyId` | UUID FK Vacancy onDelete Cascade | |
| `applicantId` | UUID FK User onDelete Cascade | |
| `status` | `ApplicationStatus`, default `pending` | No transition restrictions |
| `interviewScheduledAt` | DateTime, nullable | UTC; mandatory while interviewing |
| `interviewTimezone` | String, nullable | IANA timezone; default `Asia/Jakarta` (WIB) while interviewing |
| `interviewFormat` | `InterviewFormat`, nullable | Mandatory while interviewing |
| `interviewLocation` | String ≤2083, nullable | Mandatory while interviewing; link only if URL parses |
| `feedback` | Text, nullable | Visible to applicant; optional any status |
| `createdAt`, `updatedAt` | DateTime | Newest-first lists |

Constraints: unique `(vacancyId, applicantId)` (DB guarantees concurrent duplicate prevention).
Creation server rules: vacancy OPEN, event date >= today (Asia/Jakarta), applicant not organizer of
owning event, ≥1 validated PDF attachment; new applications start `pending`; no edit/withdraw/
reapply. On leave `interviewing`: clear `interviewScheduledAt`, `interviewTimezone`,
`interviewFormat`, `interviewLocation`. DB optional/check constraint coherence added in migration.

### DocumentAttachment
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `applicationId` | UUID FK VacancyApplication onDelete Cascade | |
| `storageKey` | String unique, required | Private bucket `application-attachments` object key |
| `originalFilename` | String, required | Preserved; sanitized only for header encoding, not stored name |
| `mimeType` | String, required | Verified `application/pdf` |
| `sizeBytes` | Int, required | ≤10 MB per file; multiple files allowed, no count/total cap |
| `createdAt` | DateTime | |

No legacy single-file URL pointer. Storage object cleanup coordinated by domain services on cascade
deletion.

### PasswordResetToken
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `userId` | UUID FK User onDelete Cascade | Target user (non-admin via web; the single admin only via server CLI) |
| `tokenHash` | String unique, required | SHA-256 of raw URL token; raw never stored |
| `issuedById` | UUID FK User, onDelete SetNull | Admin issuer snapshot `issuedByName`; nullable/system for CLI admin reset |
| `issuedByName` | String | Snapshot (e.g., admin name or `system-cli`) |
| `expiresAt` | DateTime, required | issuedAt + 1 hour |
| `usedAt` | DateTime, nullable | Single-use consumption |
| `invalidatedAt` | DateTime, nullable | Set when newer link issued |
| `createdAt` | DateTime | |

Constraints: partial unique index on `(userId)` where `usedAt IS NULL AND invalidatedAt IS NULL`
(at most one active link per user). Issuing invalidates prior active links and inserts new one in
one transaction. Expired/used/invalidated tokens invalid. Web user-management actions may issue
links only for active non-admin users; the single admin's forgotten-password link is generated only
by `scripts/admin-reset-link.ts` run by a person with server access (e.g., a developer), using the
same token table and 1-hour single-use rules.

### AuditLogEntry
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `actorId` | UUID FK User, onDelete SetNull | Admin actor generally never deleted |
| `actorName` | String | Snapshot of actor name |
| `action` | String, required | English internal code (`organization.approved`, etc.) |
| `targetType` | String, required | `organization`, `user`, `skill`, `event`, `vacancy`, `application`, `password_link`, `student_sync` |
| `targetId` | String, nullable | Target identifier (kept even after target deletion) |
| `metadata` | Json, nullable | Relevant details (e.g., previousStatus/newStatus, feedbackPresence, counts, reason) |
| `createdAt` | DateTime | Newest-first paginated 10 |

Append-only: no update/delete code paths or UI; migration may add trigger preventing UPDATE/DELETE
on `audit_log_entries` for runtime role. Records written inside the same transaction as the
mutation for: organization approve/reject, official grant/revoke, skill tag blacklist/unblacklist,
user block/unblock/deletion, admin event/vacancy deletion, organizer event/vacancy deletion,
password link issuance (web and CLI), student sync run, application status/feedback change (actor,
application, previous/new status, feedbackPresence). Never send email.

### LoginAttempt
| Field | Type / Constraint | Notes |
|-------|-------------------|-------|
| `id` | UUID PK | |
| `identifier` | String, normalized, required | Can be unknown identifier |
| `ip` | String, required | From `x-forwarded-for`/`x-real-ip` |
| `failedCount` | Int, default 0 | |
| `windowStartedAt` | DateTime | 15-minute window |
| `lockedUntil` | DateTime, nullable | Set when 5th failure occurs; 15-minute lockout |
| `createdAt`, `updatedAt` | DateTime | |
| — | Unique `(identifier, ip)` | Upsert atomically |

## Relationships Summary

- User 1—0..1 StudentProfile; User 1—0..1 OrganizationProfile; User 1—* Experience; User 1—*
  UserSkill; User 1—* VacancyApplication; User 1—* Event (createdBy); User 1—* EventOrganizer;
  User 1—* PasswordResetToken (target); User 1—* PasswordResetToken (issuedBy); User 1—*
  StudentSyncRun (actor); User 1—* AuditLogEntry (actor, SetNull).
- Event 1—* EventOrganizer; Event 1—* Vacancy; Event *—1 User (creator).
- Vacancy 1—* VacancySkill; Vacancy 1—* VacancyApplication.
- Skill 1—* UserSkill; Skill 1—* VacancySkill.
- VacancyApplication 1—* DocumentAttachment; VacancyApplication *—1 Vacancy; *—1 User (applicant).

## Cascade & Cleanup Matrix

| Delete trigger | DB cascades | Storage objects removed |
|----------------|-------------|-------------------------|
| User (non-admin permanent delete) | StudentProfile/OrganizationProfile, Experience, UserSkill, applications (as applicant) → attachments, PasswordResetToken (as target), created Events → vacancies → applications → attachments + EventOrganizer/VacancySkill, other EventOrganizer rows, Audit actor SetNull, sync actor SetNull | Target avatar + all attachment storage keys under target's applications and target-created events' applications |
| Event | EventOrganizer, Vacancy → VacancySkill, VacancyApplication → DocumentAttachment | All attachments of applications under event vacancies |
| Vacancy | VacancySkill, VacancyApplication → DocumentAttachment | All attachments of vacancy applications |
| Skill | UserSkill, VacancySkill | None |
| Application (implied via above) | DocumentAttachment | All its attachment objects |

Storage deletion is best-effort after DB commit; failures logged. DB is source of truth.

## Derived Read Models

- **Event official**: derived from creator's OrganizationProfile (`official === true &&
  verificationStatus === 'verified'`).
- **Skill match**: `matchedCount / requiredCount` using non-blacklisted viewer skill tags and the
  vacancy's non-blacklisted required skill tags; recommended for explore when `requiredCount > 0 &&
  matchedCount * 2 >= requiredCount`.
- **Upcoming interviews**: `status = interviewing AND interviewScheduledAt > now`, order
  `interviewScheduledAt ASC, id ASC`, limit 5.
- **Organizer funnel**: application counts per status across applications of events organized by
  the user; "perlu ditinjau" highlighted when pending > 0.
- **Organization labels**: `study_program` → "Himpunan Prodi", `faculty` → "BEM-DPM Fakultas",
  `university` → "UKM-Ormawa Universitas".
- **Application status labels**: `pending` → "Menunggu", `interviewing` → "Wawancara", `accepted` →
  "Diterima", `rejected` → "Ditolak".
