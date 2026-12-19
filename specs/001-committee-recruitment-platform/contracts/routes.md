# Interface Contract: Routes, Guards, and Navigation

**Feature**: 001-committee-recruitment-platform | **Date**: 2026-12-17

All pages are Server Components wrapped so session/DB reads occur inside `<Suspense>` boundaries
(Cache Components enabled). Mutations happen only through Server Actions (see `actions.md`). Route
handlers exist only for read-only authorized file delivery (see `files-and-csv.md`) and are the
documented deviation from Principle III.

## Access Guards

| Actor / condition | Behavior |
|-------------------|----------|
| Unauthenticated visitor | May access only `/login`, `/register/organization`, `/reset-password/[token]`, static assets, `/templates/*`. Any other path redirects to `/login`. `/` redirects to `/login`. |
| Signed-in student | `/` and `/login` redirect to `/student/dashboard`. May access student routes, `/profile`, `/portfolio/*`, and organizer routes (treated as verified organizer). Landing page remains `/student/dashboard`; nav includes Events if they organize. |
| Signed-in organization, `pending` | `/` → `/organizer`; organizer routes other than dashboard render the Indonesian "under admin review" blocked state/redirect to `/organizer`; all organizer mutations refused server-side; `/profile` allowed. |
| Signed-in organization, `rejected` | `/` → `/organizer`; organizer routes blocked with Indonesian "verification rejected — edit profile/contact admin" explanation; `/profile` allowed (saving resets to pending). |
| Signed-in organization, `verified` | Full organizer routes; landing `/organizer`; profile edit preserves verification/official. |
| Signed-in admin (the single seeded admin) | `/` → `/admin`; admin routes only; `/profile` edits own name/avatar/password only; no organizer/student routes required; cannot be blocked/deleted; no path creates another admin. |
| Blocked user (any role, any session) | DAL signs them out and redirects to `/login` with message `Akun dinonaktifkan oleh administrator. Alasan: {reason}`; all actions return safe blocked error after clearing session. |
| Unknown role / tampered role | 403 safe page (never raw error). |
| Unauthenticated file route request | Redirect to `/login`. Unauthorized authenticated user → 403. Missing record/object → 404. |

## Public Routes

| Route | Purpose | Query / Params |
|-------|---------|----------------|
| `/login` | Single `Username/Email` field + password field, "Masuk"; shows "Lupa kata sandi? Hubungi admin."; link to organization signup; displays throttled/blocked/invalid messages | `?alasan=` (blocked reason display), `?pesan=` optional safe notice |
| `/register/organization` | Organization signup: name, unique username, unique email, confirm password, level, optional description; on success signed in and redirected `/organizer` | — |
| `/reset-password/[token]` | Set new password with confirmation; shows Indonesian invalid/expired/used message with contact-admin instruction; on success signed in and lands on role dashboard | `token` path segment |
| `/templates/student-roster-template.csv` | Static CSV template download | — |
| `/profile` | Common own profile: student (avatar, bio, entry year, username, email, academic read-only; no experiences/skills for other roles), organization (name, avatar, level, description; username/email read-only), admin (name, avatar, password; seeded single admin cannot self-change username/email); change-password entry; logout | — |

## Student Routes (also authenticated visibility)

| Route | Purpose | Query / Params |
|-------|---------|----------------|
| `/student/dashboard` | Counts total + per status, latest 5 applications, up to 5 recommendations (skills prompt if none), up to 5 upcoming interviews, up to 5 rejection notes with feedback | — |
| `/student/explore` | OPEN vacancies, 10/page, search (division/event name), skill filters AND, "Hanya resmi" filter; cards with official badge, match count/highlights, "Direkomendasikan" badge, no-skills text; order recommended → official → `createdAt desc, id asc` | `page`, `q`, `skills` (repeatable ids), `resmi=1` |
| `/student/vacancies/[vacancyId]` | Detail: event date, status, division description, required skills with owned highlights, organizer; if applied show status/interview/feedback/attachments (no edit/withdraw); CLOSED shows "Pendaftaran ditutup"; organizer of event refused with explanation; else application form with multi-file PDF upload | — |
| `/student/applications` | "Lamaran Saya": all own applications, 10/page, vacancy/event/status Indonesian labels, links to detail | `page` |
| `/portfolio/[identifier]` | Public authenticated student portfolio resolved by account id, username, or NIM; avatar/initials, bio, experiences (paginated 10), non-blacklisted skill tags, academic info; owner sees edit affordance; experience CRUD owner-only; only students have skills/experiences | `page` (experiences) |

## Organizer Routes

| Route | Purpose | Query / Params |
|-------|---------|----------------|
| `/organizer` | Dashboard: pending/rejected banners or verified/student overview (level, verified since, counts, funnel with "perlu ditinjau" emphasis, own events with role/vacancy/applicant counts/past marking, up to 5 upcoming interviews, up to 5 collaborators) | — |
| `/organizer/events` | Events user organizes newest first, 10/page, vacancy counts | `page` |
| `/organizer/events/new` | Create event (name ≤255, description, date today+ in Asia/Jakarta; student/verified org only) | — |
| `/organizer/events/[eventId]` | Event hub: organizers, all vacancies with skills + application counts (10/page), add vacancy; creator/owner see edit/team/applications; all organizers see delete with confirmation | `page` (vacancies) |
| `/organizer/events/[eventId]/edit` | Edit event creator/owner only; manager refused server-side | — |
| `/organizer/events/[eventId]/team` | Team list 10/page, search ≥2 chars (≤5 candidates), add as owner/manager, remove, role switch (creator/owner only) | `page`, `q` |
| `/organizer/events/[eventId]/vacancies/new` | Create vacancy (division ≤50, description, status, optional required skill tags via shared tag input: seeded/popular suggestions plus any non-blacklisted free-form tag; organizer tags count toward 3-user threshold) | — |
| `/organizer/vacancies/[vacancyId]/edit` | Edit vacancy (replace skill set wholesale) / delete with confirmation (any organizer of event) | — |
| `/organizer/applications` | Applications across organized events newest first, 10/page | `page` |
| `/organizer/vacancies/[vacancyId]/applications` | Applications for one vacancy newest first, 10/page | `page` |
| `/organizer/applications/[applicationId]` | Applicant snapshot (academic or "belum dilengkapi", non-blacklisted skill tags, experiences, downloadable attachments), evaluation form (status any; feedback optional; interviewing requires schedule+timezone+format+location; leaving clears fields) | — |

## Admin Routes

| Route | Purpose | Query / Params |
|-------|---------|----------------|
| `/admin` | Counts (students, organizations, official vs non-official events, total applications, total vs blacklisted skill tags); queue oldest 5 pending orgs oldest-first with inline approve/reject (no skill queue) | — |
| `/admin/organizations` | "Organisasi": all organizations (pending/verified/rejected) 10/page, search/filter by status/name/level, approve/reject for pending, official grant/revoke for verified | `page`, `q`, `status`, `level` |
| `/admin/verifications` | Pending organization profiles newest first 10/page, account name, registration date, level label, description truncated 150 chars, approve/reject | `page` |
| `/admin/student-sync` | CSV template link, upload, result summary counts + per-row conflicts, sync history 10/page | `page` |
| `/admin/users` | Separate active/blocked lists, 10/page; search name/username/email/NIM/org level; role filter all/student/organization/admin; block with required reason, unblock, issue password link (copyable, non-admin only), permanently delete non-admin with confirmation; the single admin account has no action controls and is refused server-side; admin reset link is CLI-only | `tab=active\\|blocked`, `page`, `q`, `role` |
| `/admin/skills` | Skill tags 10/page; search; sort name/student usage count/vacancy count/last updated; filter active vs blacklisted; blacklist (removes profile/vacancy links, blocks future use) and unblacklist (allows future use; seeded tags reappear as suggestions immediately; removed links not restored) | `page`, `q`, `sort`, `filter` |
| `/admin/events` | All events 10/page with delete action (confirmation) and usual cascade | `page`, `q` |
| `/admin/vacancies` | All vacancies 10/page with delete action (confirmation) and usual cascade | `page`, `q` |
| `/admin/audit-log` | Append-only entries newest first 10/page, Indonesian labels, actor/action/target/timestamp; no edit/delete | `page` |

## File Delivery Routes (read-only)

| Route | Authorization | Responses |
|-------|---------------|-----------|
| `GET /api/files/attachments/[attachmentId]` | Applicant, any organizer (creator/owner/manager) of owning event, or admin | 200 bytes with original filename; 302 `/login` if unauthenticated; 403 if unauthorized; 404 if record/object missing |
| `GET /api/applications/[applicationId]/download` | Same as attachment | 200 ZIP of all attachments preserving filenames; 302/403/404 as above |
| `GET /api/files/avatars/[userId]` | Any authenticated user | 200 image; 302 `/login` if unauthenticated; 404 if missing/object absent |

## Navigation Contract (role-specific)

- Student: Dashboard, Explore, Lamaran Saya, Profile; plus Events when they organize any event.
- Organization: Dashboard, Events, Applications, Profile.
- Admin: Dashboard, Organisasi, Student Sync, Users, Skills, Verifications, Events, Vacancies,
  Audit Log; Profile common.
- Logout available from shell; change password from profile.

## Pagination Contract

- `PAGE_SIZE = 10` for every collection listed in FR-059.
- `page` param defaults to 1; invalid/non-positive → 1; out-of-range clamps to last valid page
  (or empty page 1 when total = 0); page controls always render safely with preserved filters.
- Fixed lists: dashboard top-5, queue oldest-5, team search max 5.
