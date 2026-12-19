# Feature Specification: Committee Recruitment Platform Rebuild

**Feature Branch**: `001-committee-recruitment-platform`

**Created**: 2026-12-16

**Status**: Draft

**Input**: User description: "Rebuild the legacy Committee Recruitment Platform (student portfolios, organization-run events and vacancies, team collaboration, application review, interview scheduling, admin moderation) with a new student account model sourced from the college main database: students no longer sign up, log in with their student ID (NIM), receive an admin-sent 1-hour password reset link for first-time access, and see a contact-admin message instead of a forgot-password flow. All user-facing content must be primarily in Indonesian while code stays in English."

## Clarifications

### Session 2026-12-16

- Q: Where should admins manage an organization's "official" status and see verified organizations? → A: Dedicated admin "Organisasi" page listing all organizations (pending, verified, rejected) with verification actions and the official toggle; the Verifications page keeps the pending list and the dashboard keeps its pending queue.
- Q: How should the admin get the student roster into the platform during sync? → A: Admin uploads a roster file (CSV, downloadable template) exported from the college database; the system validates, creates/updates, reports per-row conflicts, and requires no live college-system connection.
- Q: When an admin issues a password link for a student or another user, how should the link reach that user? → A: The system displays a copyable 1-hour link to the admin; the admin sends it manually (e.g., WhatsApp/email) and the system does not email password links.
- Q: Should email verification remain a required step for organizations, or be removed? → A: Remove email verification entirely: no verification emails, notices, or tokens; organization access is gated solely by admin verification.
- Q: Beyond displaying an official badge, how should official status affect vacancy discovery? → A: Both — official events sort ahead of non-official events by default and exploration offers an official-only filter. Ordering keeps the legacy recommended-first rule: recommended vacancies sort before non-recommended ones, official events sort before non-official within the same tier, remaining ties use a stable deterministic order; dashboard recommendations rank by matched skill count with official events winning ties.

### Session 2026-12-17

- Q: What should the login and account identifier model be for every role? → A: The login screen always shows two fields, "Username/Email" and password. Students' username is initially their NIM; after signing in students may change their username and add or change an email, and they may sign in with either their username or that email. Organizations and admins sign in with their username or email.
- Q: Which fields should an organization provide when registering? → A: Name, unique username (e.g., bem.ft or hmti_ft), unique email, confirmed password, organization level, and an optional description editable later.
- Q: Which accounts should an admin be able to permanently delete, and what should happen to their data? → A: The single admin is a superadmin and may permanently delete any non-admin account (student or organization) with full cascade; the admin account cannot be deleted by anyone, and organization rejection remains a separate non-deleting action.
- Q: Which lists should be paginated, and at what page size? → A: All collection lists use server-side pagination with 10 items per page and page controls; fixed top-5 dashboard/queue lists and the 5-result team search remain capped as specified.
- Q: Should the superadmin also be able to delete events and vacancies, given the dropped organizer-side vacancy delete UI? → A: Admins may delete any event or vacancy, and organizers (including student organizers) may delete events and vacancies under the existing organizer permissions; the organizer-side vacancy delete UI is no longer dropped. Past-dated events are not supported and event dates must be today or later.
- Q: Who can issue a password reset link for the admin account that has forgotten its password? → A: There is only one admin account; a forgotten-password link for the admin is generated via a command-line tool rather than through the web app, kept to a minimum. Any person with server access (e.g., a developer) may run the tool. There is no web-based admin password reset UI for the admin account.
- Q: How should skill tagging and suggestions work? → A: There is no approval or suggestion queue. Any user adding a skill can attach any non-blacklisted tag (students on their profile; event organizers on vacancy requirements). A tag becomes a suggestion for other users only after at least 3 distinct users use it (on student profiles or vacancy requirements), except common tags seeded into the database at deployment, which are always suggested; admins can blacklist tags (e.g., NSFW).
- Q: When an admin blacklists a skill tag, what happens to existing uses? → A: The tag is removed from all student profiles and vacancy requirements and future use is blocked.
- Q: Can organizers add arbitrary skill tags to a vacancy's required-skills list? → A: Yes — the same tag input is used for student profiles and vacancy requirements; any event organizer can add any non-blacklisted tag to a vacancy, and the 3-user threshold only controls which tags appear as suggestions. Organizer-attached tags count toward the threshold.
- Q: How is the admin account created and how many admin accounts exist? → A: Exactly one admin account exists throughout the app. It is created by a seeder, with username, email, and password supplied via environment variables.
- Q: How are email addresses used? → A: Email addresses are used for login and as information records only; the system does not send emails.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin syncs students from the college main database (Priority: P1)

An admin uploads a CSV roster exported from the college main database (with a downloadable template). Each valid row creates or updates a student account with academic identity (NIM, name, optional email, faculty, study program, entry year) but no usable password yet. Invalid/conflicting rows are reported individually. Students never register themselves.

**Why this priority**: Without provisioned student accounts the core applicant base cannot exist, and self-registration must be removed.

**Independent Test**: An admin uploads a CSV with valid, new, updated, and conflicting rows; accounts are created/updated, conflicts are reported per row, and the public student registration page is gone.

**Acceptance Scenarios**:

1. **Given** no student exists for NIM `2410817110001`, **When** the admin uploads a roster CSV containing that student, **Then** a student account and student profile are created, with no usable password set.
2. **Given** a student account already exists for a NIM, **When** a sync row contains updated name/faculty/program/entry year for that NIM, **Then** the existing account/profile is updated and the student's username, email, role, password, avatar, bio, skills, experiences, applications, and block state are untouched.
3. **Given** a row has a NIM/username or email that conflicts with an existing account or another row, or is missing a required field, **When** the admin uploads the roster, **Then** that row is skipped and reported with its row number and reason in the sync result, and all other valid rows are still processed.
4. **Given** students were removed from the source roster, **When** the admin uploads a roster, **Then** existing student accounts are never deleted or blocked automatically.
5. **Given** an unauthenticated visitor or organization, **When** they attempt to open any student registration page, **Then** no such page exists and no student account can be created by self-registration.
6. **Given** the admin opens the student sync page, **When** they view it, **Then** a downloadable CSV template (NIM, name, optional email, faculty, study program, optional entry year) is offered, and the result summary shows counts of created/updated/skipped rows and per-row reasons.

---

### User Story 2 - Student signs in for the first time with an admin-issued password link (Priority: P1)

A newly synced student gets a password-setting link from the admin (the system displays a copyable link valid for 1 hour; the admin shares it manually). After setting a password, the student logs in with their username (initially their NIM) or added email and password. There is no self-service "forgot password" flow; the login screen simply tells users to contact the admin.

**Why this priority**: Students have no signup; this is their only path into the product.

**Independent Test**: Admin triggers the link for a synced student; the student opens it, sets a password, signs in with NIM, and a second use or expired link is rejected.

**Acceptance Scenarios**:

1. **Given** a synced student with no password, **When** the admin generates a password setup link, **Then** a single-use link that expires 60 minutes after issuance is generated and displayed copyably to the admin; no password-link email is sent.
2. **Given** a valid password link, **When** the student opens it and submits a valid new password with confirmation, **Then** the password is set, the token is consumed, and the student is signed in and lands on the student dashboard.
3. **Given** a link is expired, already used, or invalidated by a newer link, **When** the student opens it, **Then** the page explains the link is no longer valid and instructs them to contact the admin, with no password change.
4. **Given** the login page, **When** the visitor looks for password recovery, **Then** no forgot-password flow is offered; the UI shows a message instructing them to contact the admin.
5. **Given** a student account with no password yet, **When** they attempt to log in with their username (initially NIM) and any password, **Then** login fails with a message to use the link from the admin or contact the admin (no account lockout counted as a password guess beyond normal throttling).
6. **Given** a student enters their username (initially their NIM) or added email and correct password, **When** they choose "Masuk", **Then** they are signed in and routed to the student dashboard. The login screen always shows one "Username/Email" field and one password field.
7. **Given** a student or organization forgot their password, **When** an admin issues a new password link from user management, **Then** any previous unused link for that user is invalidated, the new link expires in 1 hour, and the user can set a new password through the same flow. **Given** the admin forgot their password, **When** a server command-line tool generates a password link, **Then** the same single-use 1-hour link flow applies; no web UI issues admin password links.

---

### User Story 3 - Organization registers and awaits admin verification; admin may grant "official" status (Priority: P1)

An organization signs up with name, unique username (e.g., bem.ft or hmti_ft), unique email, confirmed password, organization level, and optional description. It logs in immediately and sees an "under review" dashboard until an admin verifies it. Admin verification and "official organization" status are separate: only verified organizations can be official, but not all verified organizations are official. There is no email verification step.

**Why this priority**: Organizations are the recruiting side; verification gates event creation while "official" is a new trust distinction.

**Independent Test**: Register an organization, confirm organizer features are blocked while pending, approve it as admin, then flag it official and observe official badges on its events.

**Acceptance Scenarios**:

1. **Given** a visitor on the organization signup page, **When** they submit valid name, normalized-unique username, normalized-unique email, confirmed password, level, and optional description, **Then** an organization account and profile with status `pending` are created atomically and the user is signed in immediately with no email-verification step.
2. **Given** an organization whose profile status is `pending` or `rejected`, **When** they try to reach events, vacancies, team, or application review by any route or action, **Then** the server redirects/blocks to the organizer dashboard with an Indonesian explanation ("under admin review" or "verification rejected").
3. **Given** a pending organization, **When** an admin approves it, **Then** status becomes `verified`, verified-at is set, and organizer features unlock.
4. **Given** a pending organization, **When** an admin rejects it from either the dashboard queue or the verifications page, **Then** status becomes `rejected`, verified-at and official status are cleared, the account is kept, and the organization can edit its profile to re-apply (status returns to `pending`).
5. **Given** a verified organization that is not official, **When** an admin grants official status, **Then** it is marked official and its events display the official badge. **Given** an unverified or rejected organization, **When** anyone attempts to grant official status, **Then** the action is refused; an official organization that becomes rejected loses official status.
6. **Given** an organization editing its profile, **When** it is `rejected`, **Then** saving resets status to `pending`; **When** it is `verified`, **Then** saving keeps it `verified` (and keeps official status).
7. **Given** an organization's email or username is already registered (case-insensitive, trimmed), **When** they try to register again, **Then** registration is rejected with a duplicate-email or duplicate-username message.

---

### User Story 4 - Authentication security and account lifecycle for all roles (Priority: P1)

All accounts share secure login, throttling, block enforcement, password change, logout, and role-based landing pages. Blocked accounts are signed out on their next request and shown the reason.

**Why this priority**: Baseline safety and access control for every role.

**Independent Test**: Exercise login throttling, block/unblock at login, password change, logout, root redirect, and role dashboards.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor, **When** they open `/`, **Then** they are redirected to the login page; any non-login/non-signup page redirects to login.
2. **Given** emails or usernames with surrounding spaces or uppercase letters, **When** the user logs in or registers, **Then** the identifier is trimmed and lower-cased before lookup/unique checks.
3. **Given** 5 failed login attempts for the same identifier and client IP, **When** a 6th attempt occurs, **Then** the attempt is throttled and a wait message is shown until the lockout window passes.
4. **Given** a user with a block timestamp, **When** they make any request, **Then** they are signed out immediately and redirected to login showing "Akun dinonaktifkan oleh admin. Alasan: …" with the stored reason.
5. **Given** a signed-in user, **When** they open change password and supply the correct current password plus a valid confirmed new password, **Then** the password changes; a wrong current password fails.
6. **Given** a signed-in user, **When** they log out, **Then** their session is ended and protected pages redirect to login.
7. **Given** a successful login, **When** the user has role student/organization/admin, **Then** they land on the student/organizer/admin dashboard respectively; **Given** an unrecognized role, **Then** access is denied (403).
8. **Given** any user, **When** they look for self-service account deletion, **Then** no such capability exists (legacy dead components are not exposed); organizations and admins cannot self-change email or username, while students manage their login email and username from their profile.

---

### User Story 5 - Student builds a portfolio: profile, experiences, and skills (Priority: P2)

A student maintains a profile with bio, avatar, entry year, experiences, and a set of skill tags attached from seeded/popular suggestions or added freely.

**Why this priority**: The portfolio is the applicant's core asset and data shown to reviewers.

**Independent Test**: Edit profile, upload avatar, CRUD experiences, add/remove arbitrary skill tags, confirm a tag only becomes a suggestion after 3 distinct users use it (on student profiles or vacancy requirements), verify seeded tags appear immediately, and view the public portfolio by NIM and account ID.

**Acceptance Scenarios**:

1. **Given** a student, **When** they edit their profile, **Then** they can change avatar, bio, entry year, login username, and login email (adding one if absent); NIM, name, faculty, and study program are shown read-only as sourced from the college database.
2. **Given** an avatar image ≤5 MB, **When** uploaded, **Then** it is accepted and displayed; **When** it is not an image or exceeds 5 MB, **Then** it is rejected with an Indonesian error.
3. **Given** a student adds/edits/deletes an experience with title ≤100 chars and required description, **Then** the change persists and only the owner can perform it; another user's attempt is refused server-side.
4. **Given** the skill tag input, **When** the student types at least one character, **Then** up to 10 non-blacklisted suggestion tags whose names contain the text are offered, consisting of seeded common tags plus tags used by at least 3 distinct users (on student profiles or vacancy requirements); selecting adds immediately, removing detaches immediately, and re-adding an existing one is a no-op.
5. **Given** a student types a skill tag that does not exist, **When** they add it, **Then** the tag is created with its trimmed name and attached immediately; it is not offered as a suggestion to other users until at least 3 distinct users use it on profiles or vacancy requirements (unless it is a seeded common tag).
6. **Given** a user adds a tag matching an existing tag ignoring case and surrounding whitespace, **Then** the existing tag is attached instead of creating a duplicate; a blacklisted tag is refused and cannot be attached or added to a vacancy.
7. **Given** a portfolio URL by account ID or by NIM, **When** any authenticated user opens it, **Then** they see avatar/initials fallback, bio, experiences, non-blacklisted skill tags, and academic info (NIM, study program, faculty, entry year); the owner also sees an edit-profile affordance. No privacy settings restrict authenticated viewing.
8. **Given** a student profile page, **When** any user views the profile, **Then** the student's own name, experiences, skill tags, and academic info are shown; only the owner can edit. Only students have skills and experiences; organizations and admins have neither.
9. **Given** an applicant's profile is viewed during review, **Then** their non-blacklisted skill tags are shown; blacklisted tags are never displayed.

---

### User Story 6 - Student explores open vacancies with search, skill filters, and matching (Priority: P2)

A student browses only OPEN vacancies, searches by division or event name, filters by required skills (AND), and sees per-card skill match counts, highlights for skills they have, and recommended badges.

**Why this priority**: Discovery is how students find relevant openings.

**Independent Test**: Seed OPEN and CLOSED vacancies, search text, apply skill filters, and verify matching counts, recommendation badges, and sort order.

**Acceptance Scenarios**:

1. **Given** OPEN and CLOSED vacancies exist, **When** a student opens explore, **Then** only OPEN vacancies appear, paginated 10 per page with page controls; closed vacancies are absent from exploration and recommendations.
2. **Given** search text, **When** entered, **Then** vacancies whose division name or event name contains the text (case-insensitive) are listed.
3. **Given** multiple skill filters selected, **When** applied, **Then** only vacancies requiring ALL selected skills are listed.
4. **Given** a vacancy with required skills, **When** its card renders, **Then** it shows event, organizer name (creator preferred, otherwise first owner/organizer), required skills with the viewer's owned skills highlighted, and a "matched / required" skill-match count; a vacancy with no required skills shows "tidak ada skill khusus yang dibutuhkan".
5. **Given** a viewer's skills cover at least 50% of a vacancy's required skills and at least one skill is required, **When** the list renders, **Then** the vacancy is badged "Direkomendasikan" and recommended vacancies sort before non-recommended ones; within each tier (recommended and non-recommended), vacancies from official organizations sort before non-official vacancies; remaining ties preserve a stable deterministic order.
6. **Given** an event created by an officially marked organization, **When** its vacancy card renders, **Then** the official event badge is shown. **When** the student enables the "Hanya resmi" filter, **Then** only vacancies of official events are listed, with search, skill filters, recommendation, and ordering rules still applied.
7. **Given** the vacancy detail page, **When** opened, **Then** it shows event date, vacancy status, division description, required skills with the viewer's skills highlighted, and organizer name. If the viewer already applied, it shows application status, interview details while interviewing, committee feedback when present, and downloadable attachments, with no edit/withdraw controls. If the vacancy is CLOSED, it shows "Pendaftaran ditutup". If the viewer is an organizer of the event, applying is refused with an explanation. Otherwise the application form is offered.

---

### User Story 7 - Student applies to a vacancy with PDF documents and tracks applications (Priority: P2)

A student uploads one or more PDF files and submits one application per vacancy. New applications start `pending`. They track all applications in "Lamaran Saya".

**Why this priority**: This is the central conversion flow of the platform.

**Independent Test**: Apply with multiple PDFs, attempt duplicate application, try invalid file types/sizes, verify server-side rejection for closed/past/own-event, and view My Applications.

**Acceptance Scenarios**:

1. **Given** an OPEN vacancy of a non-past event and the viewer is not an organizer of its event, **When** they submit with at least one PDF each ≤10 MB, **Then** an application with status `pending` is created with one attachment per file, preserving original filenames.
2. **Given** multiple files are selected in the form (single or multi upload), **When** all are valid PDFs ≤10 MB, **Then** all are attached; no total file-count or total-size limit applies beyond per-file rules.
3. **Given** no file, a non-PDF file, or a PDF over 10 MB, **When** submitted, **Then** the server rejects the application and no application/attachments are saved.
4. **Given** the student already has an application to that vacancy, **When** they submit again (including via concurrent requests), **Then** the server refuses with "Kamu sudah melamar lowongan ini" and at most one application exists in stored data.
5. **Given** the vacancy is CLOSED, its event date is before today, or the applicant is an organizer of the owning event, **When** they attempt to submit (even bypassing the UI), **Then** the server rejects the application with a clear reason and saves nothing.
6. **Given** "Lamaran Saya", **When** opened, **Then** the student sees all their applications paginated 10 per page with vacancy, event, and current status (Indonesian labels: Menunggu, Wawancara, Diterima, Ditolak), each linking to the vacancy detail.

---

### User Story 8 - Student dashboard summarizes progress, recommendations, interviews, and rejection notes (Priority: P2)

A student sees application counts, latest applications, smart recommendations excluding already-applied vacancies, upcoming interviews, and rejection feedback.

**Why this priority**: The dashboard is the student's home and surfaces time-sensitive items.

**Independent Test**: Seed applications and vacancies for a student and verify counts, recommendation ranking/exclusions, interview ordering, and rejection notes.

**Acceptance Scenarios**:

1. **Given** a student with applications, **When** the dashboard loads, **Then** it shows total applications and counts per status (pending/interviewing/accepted/rejected) and the latest 5 applications with status and link to detail.
2. **Given** a student with skills, **When** recommendations render, **Then** up to 5 OPEN vacancies sharing at least one student skill and not already applied to are shown, ranked by number of matched skills (official events winning ties), with official badges where applicable; with no skills, a prompt asks the student to complete their skills.
3. **Given** the student has applications with status `interviewing` and a future interview schedule, **When** the dashboard loads, **Then** up to 5 are shown soonest first with format and location (rendered as a link only when the location parses as a URL), and the same set/order appears on the organizer dashboard for that event.
4. **Given** the student has rejected applications carrying feedback, **When** the dashboard loads, **Then** up to 5 are shown as rejection notes with the feedback text.

---

### User Story 9 - Organizer (organization or student) creates and manages events (Priority: P3)

A verified organization — or any student account, intentionally treated as an eligible organizer — creates events, views events they organize, edits events as creator/owner, deletes events as any organizer of the event, and enters the event detail hub. Event official status is inherited from an official organization creator.

**Why this priority**: Events are the containers for vacancies and teams.

**Independent Test**: As a verified organization and as a student, create an event, confirm membership as creator, verify edit/delete permissions by role, and check official inheritance.

**Acceptance Scenarios**:

1. **Given** an eligible organizer, **When** they create an event with name ≤255, required description, and event date (day, today or future only), **Then** the event is created and the creator is atomically attached as organizer with role `creator`, and the event is official only if the creator's account is an organization currently marked official. A date before today is rejected with an Indonesian validation error.
2. **Given** a student account, **When** it opens the organizer area, **Then** it is admitted as verified (no verification gate), can create/manage/delete events, vacancies, teams, and reviews, and its events are never official.
3. **Given** an organization account with pending or rejected verification, **When** it attempts any event/vacancy/team/review action, **Then** the server refuses; students are not subject to this gate.
4. **Given** the events list, **When** opened, **Then** events the user organizes appear newest first, paginated 10 per page with page controls, with vacancy counts (role-specific navigation includes Events for organizations and students who organize).
5. **Given** an event detail page, **When** any organizer (creator, owner, or manager) opens it, **Then** they see organizers, all vacancies with required skills and application counts, entries to add vacancy, and an entry to delete the event; **Given** creator/owner, additional entries to edit event, manage team, edit vacancies, and view applications appear.
6. **Given** the creator or an owner, **When** they edit event fields, **Then** changes save; a manager is refused. **Given** any organizer of the event (creator, owner, or manager) or an admin, **When** they delete the event with confirmation, **Then** the event, its vacancies, applications, attachments, skill links, and organizer links are deleted; other non-organizer roles are refused.

---

### User Story 10 - Organizer manages vacancies within an event (Priority: P3)

Any organizer of an event can create and edit its vacancies (division, description, status, required skills).

**Why this priority**: Vacancies are what students apply to.

**Independent Test**: As manager, create/edit a vacancy with skills and status toggle, verify replacement of required skills, and confirm closed vacancy effects.

**Acceptance Scenarios**:

1. **Given** any organizer (including manager) of an event, **When** they create a vacancy with division ≤50, required description, status OPEN/CLOSED, and optional required skill tags, **Then** it is created; the shared tag input suggests seeded/popular tags and allows adding any non-blacklisted tag.
2. **Given** an existing vacancy, **When** an organizer edits division, description, status, or skills, **Then** the vacancy updates and its required skill set is replaced wholesale by the submitted set.
3. **Given** an edited vacancy marked CLOSED, **When** a student returns to it, **Then** it shows the closed state and excludes it from exploration and recommendations. **Given** any organizer of the owning event or an admin, **When** they delete the vacancy with confirmation, **Then** the vacancy and its applications and attachment files are deleted; other users are refused. Organizers (including student organizers) and admins also have a vacancy-delete UI.

---

### User Story 11 - Organizer manages the event team (Priority: P3)

Organizers view team membership; creator/owner can search users by name or NIM, add collaborators as owner/manager, remove non-creator/self members, and switch owner ⇄ manager.

**Why this priority**: Team collaboration controls who can manage events and review applicants.

**Independent Test**: Add a student and an organization as owner/manager, test permissions, self-removal, creator protection, and role changes.

**Acceptance Scenarios**:

1. **Given** any organizer, **When** they open team management, **Then** they can see the team paginated 10 per page with page controls; only creator/owner can make changes, and managers/other roles are refused server-side.
2. **Given** a creator/owner types at least 2 characters, **When** searching, **Then** up to 5 student or organization accounts not already on the team are returned, matched by name or student NIM (and, for admins' broader user search, email/organization level separately).
3. **Given** a selected non-member user, **When** added, **Then** they become an organizer with role owner or manager (direct add, no invitation/acceptance); already-members cannot be added twice.
4. **Given** a team member, **When** the creator/owner removes them, **Then** removal succeeds unless the target is themselves or the creator; the creator can never be removed, can never have their role changed, and nobody can remove themselves.
5. **Given** a non-creator member with role owner or manager, **When** a creator/owner changes their role, **Then** it switches between owner and manager only; any attempt to change the creator's role is refused.

---

### User Story 12 - Organizer reviews applications and schedules interviews (Priority: P3)

Any organizer of the owning event views applications for their events, inspects applicant snapshots, evaluates status with optional feedback, and schedules interviews while status is `interviewing`.

**Why this priority**: Selection and interview scheduling deliver recruiting value.

**Independent Test**: From applications index and per-vacancy list, open an application, move statuses freely including interviewing with required schedule/format/location, and confirm clearing on leaving interviewing.

**Acceptance Scenarios**:

1. **Given** an organizer, **When** they open the applications index, **Then** they see applications to vacancies of events they organize, newest first, paginated 10 per page; per-vacancy view lists that vacancy's applications newest first, paginated 10 per page.
2. **Given** an application detail, **When** opened by any organizer of the owning event, **Then** they see the applicant snapshot: academic profile (or "belum dilengkapi"), skill tags, experiences, and downloadable attachments. Only organizers of the owning event may view/evaluate (admins may download files but have no review UI).
3. **Given** the evaluation form, **When** the organizer selects any of `pending`, `interviewing`, `accepted`, `rejected` and saves optional feedback, **Then** status changes with no transition restrictions and feedback is saved.
4. **Given** status `interviewing` is chosen, **When** any of interview schedule (with explicit timezone, default WIB), format (`online`/`offline`), or location/link (≤2083 chars) is missing, **Then** the server refuses with Indonesian field errors; **When** all three are present, **Then** saving succeeds.
5. **Given** an application currently interviewing, **When** the organizer changes status to any other value, **Then** schedule, timezone, format, and location are cleared; **When** they keep it interviewing, **Then** the three fields remain mandatory.
6. **Given** feedback is entered, **When** the applicant views the vacancy detail (or their rejection notes if rejected), **Then** the feedback text is visible to the applicant. Interview location is rendered as a link only when it parses as a URL, otherwise as plain text.

---

### User Story 13 - Organizer dashboard surfaces status, funnel, events, interviews, and collaborators (Priority: P3)

Verified organizations, students, and unverified organizations each see an appropriate organizer dashboard.

**Why this priority**: The organizer home page must guide pending accounts and give verified ones operational overviews.

**Independent Test**: Load the organizer dashboard for pending, rejected, verified organization, and student accounts and verify banners, counts, and lists.

**Acceptance Scenarios**:

1. **Given** a pending organization, **When** it opens its dashboard, **Then** a banner says "Akun sedang ditinjau admin — kamu belum dapat membuat kegiatan"; for rejected, a banner instructs fixing the profile or contacting admin; a student opening it is treated as verified.
2. **Given** a verified organization (or student), **When** the dashboard loads, **Then** it shows organization level, verified-since date (when applicable), counts (total events, open vacancies, total applications, funnel per status with "perlu ditinjau" highlighted when pending > 0), own events with role, open-vacancy and applicant counts, past-event marking, up to 5 upcoming interviews across events soonest first with candidate/division/time/format/location, and up to 5 collaborators across events.

---

### User Story 14 - Admin dashboard shows platform stats and oldest pending verification queue (Priority: P4)

Admins see counts, platform stats, and the oldest 5 pending organization verification items with inline approve/reject.

**Why this priority**: Moderation and verification queues are required for platform operation.

**Independent Test**: Seed pending orgs and verify counts, oldest-first queue limit 5, and inline actions.

**Acceptance Scenarios**:

1. **Given** platform data, **When** the admin dashboard loads, **Then** it shows counts of students, organizations, official vs non-official events, total applications, total skills vs blacklisted skills.
2. **Given** more than 5 pending organizations, **When** the dashboard loads, **Then** the queue shows the oldest 5 (oldest first) with inline approve/reject.
3. **Given** a pending organization in the queue, **When** the admin approves, **Then** it becomes `verified` with verified-at set; **When** rejected, **Then** it becomes `rejected`, verified-at and official cleared, and the account is kept.
4. **Given** the admin detail pages for verifications and skills, **Then** they exist and use the same unified rejection semantics as the queue for organizations (no admin reject ever deletes an organization account; permanent account deletion is a separate explicit action in user management).

---

### User Story 15 - Admin verifies organizations and manages official status (Priority: P4)

A dedicated admin "Organisasi" page lists all organizations (pending, verified, rejected) with search/filter and actions, while the verifications page focuses on all pending organization profiles newest first with details and approve/reject actions. Official status for verified organizations is granted/revoked on the "Organisasi" page.

**Why this priority**: Organization trust is a core platform gate and the official concept is new in this version.

**Independent Test**: Open the verifications page, approve/reject pending orgs, and from the "Organisasi" page filter all organizations and toggle official on verified orgs; verify rejected orgs can re-apply.

**Acceptance Scenarios**:

1. **Given** pending organization profiles, **When** the verifications page loads, **Then** all appear newest first, paginated 10 per page, with account name, registration date, level label, and description truncated at 150 characters; the same unified approve/reject actions are available.
2. **Given** the "Organisasi" page, **When** it loads, **Then** all organizations appear paginated 10 per page with status (pending/verified/rejected), level, registration date, and official flag, searchable/filterable by status, name, and level, with approve/reject actions for pending ones.
3. **Given** the verifications page or "Organisasi" page, **When** the admin rejects, **Then** the organization becomes `rejected` and the account is kept (same semantics as dashboard); the organization is never deleted. On approval, it becomes `verified` with verified-at set.
4. **Given** a verified organization on the "Organisasi" page, **When** the admin marks it official, **Then** it keeps verified status and is flagged official; **When** the admin revokes official, **Then** it becomes non-official. Official cannot be granted to pending/rejected organizations.
5. **Given** an official organization's events, **When** any event/vacancy card renders, **Then** the official badge is derived from the creator organization's current official status, not a self-declared event flag.

---

### User Story 16 - Admin blacklists inappropriate skill tags (Priority: P4)

Admins browse, search, sort, and filter skill tags and blacklist/unblacklist tags (e.g., NSFW). Blacklisting removes the tag from all student profiles and vacancy requirements and blocks future use.

**Why this priority**: Skill tags are user-created, so moderation is required to keep them safe.

**Independent Test**: Blacklist a tag already used on profiles/vacancies, verify it is removed everywhere and refused on new use, then unblacklist it and verify suggestions can include it again.

**Acceptance Scenarios**:

1. **Given** skill tags exist, **When** the admin views skills management, **Then** the list is paginated 10 per page; they can search and sort by name, student usage count, vacancy count, or last updated, and filter by active vs blacklisted.
2. **Given** an admin blacklists a tag, **When** confirmed, **Then** the tag is marked blacklisted, all existing student-skill and vacancy-skill links for it are removed, and any later attempt to attach it to a profile or vacancy is refused server-side.
3. **Given** a blacklisted tag, **When** the admin unblacklists it, **Then** it becomes available for future use and can appear as a suggestion when seeded or used by at least 3 distinct users (on profiles or vacancy requirements); a seeded tag reappears as a suggestion immediately, while previously removed links are not restored.
4. **Given** any tag name, **When** a user attaches it ignoring case and surrounding whitespace, **Then** it maps to the existing normalized tag; a duplicate tag row is never created by any path.

---

### User Story 17 - Admin superadmin manages users, events, and vacancies: search, filter, block/unblock, delete, and issue password links (Priority: P4)

The single admin is superadmin: it views separate active and blocked user lists, searches by name/username/email/NIM/organization level, filters by role, blocks with a required reason, unblocks, generates copyable password links, permanently deletes non-admin accounts, and manages/deletes any event or vacancy. The app never has more than one admin account.

**Why this priority**: User moderation, full superadmin management, and the admin-controlled password recovery path are required.

**Independent Test**: Search/filter users, block/unblock with reasons, confirm admins are protected, trigger a password link, delete a non-admin user with cascade, and delete events/vacancies as admin.

**Acceptance Scenarios**:

1. **Given** the users management page, **When** loaded, **Then** active and blocked lists are separate and paginated 10 per page; search matches name, username, email, NIM, or organization level; role filter supports all/student/organization/admin.
2. **Given** a non-admin active user, **When** the admin blocks with a reason ≤255 chars, **Then** blocked-at and reason are set; **When** the reason is missing/over limit, **Then** the action is refused.
3. **Given** a blocked user, **When** the admin unblocks, **Then** blocked-at and reason are cleared. Blocking does not delete/alter the user's events, applications, or files.
4. **Given** the single admin account, **When** someone attempts to block or permanently delete it (via UI or server action), **Then** the server refuses; the admin account is excluded from actionable lists and cannot be permanently deleted or blocked. No path may create a second admin account.
5. **Given** an active non-admin user (student or organization), **When** the admin generates a password reset link, **Then** a single-use link expiring in 1 hour is generated and displayed copyably to the admin for manual sharing, prior unused links are invalidated, no password-link email is sent, and the action is audited. The single admin account's forgotten-password link is generated via the command-line tool, not this page.
6. **Given** admin search of organizations, **Then** organization level is searchable as specified (level labels: Himpunan Prodi / BEM-DPM Fakultas / UKM-Ormawa Universitas).
7. **Given** a non-admin student or organization account, **When** the admin permanently deletes it after confirmation, **Then** the account, profile, experiences, skill links, applications and attachment files, password links, and organizer memberships are deleted, events they created are deleted with their vacancies, and the action is audited; organization rejection remains a separate action that never deletes the account.
8. **Given** any event or vacancy, **When** an admin deletes it after confirmation from the admin management pages, **Then** it is deleted with its usual cascade (vacancies, applications, attachments, skill links, organizer links as applicable), pages are paginated 10 per page, and the action is audited. Organizers (including student organizers) can likewise delete their own events and vacancies under organizer permissions.

---

### User Story 18 - Audit trail records moderation and application decisions (Priority: P4)

Every sensitive admin and application decision is recorded with actor, action, target, and timestamp, and admins can view the log.

**Why this priority**: Resolves the legacy accountability gap (P0 rewrite priority).

**Independent Test**: Perform org approval/rejection, official toggle, skill blacklist/unblacklist, block/unblock, user deletion, event/vacancy deletion, password link issue, student sync, and application status/feedback change; verify each appears in the audit log.

**Acceptance Scenarios**:

1. **Given** an admin approves/rejects an organization, grants/revokes official, blacklists/unblacklists a skill tag, blocks/unblocks or permanently deletes a user, deletes an event or vacancy, issues a password link, or runs a student sync, **When** the action succeeds, **Then** an audit entry is written with actor, action, target, timestamp, and relevant metadata.
2. **Given** an organizer saves an application status or feedback change, **When** it succeeds, **Then** an audit entry records actor, application, previous status, new status, and feedback presence.
3. **Given** an admin opens the audit log page, **Then** entries are listed newest first and paginated 10 per page with actor, action, target, and timestamp, readable in Indonesian; the log is append-only (no edit/delete UI or action).

---

### User Story 19 - Authorized private file downloads (Priority: P2)

Applicants, organizers of the owning event, and admins can download application attachments and complete application files; all files live in private storage served through authorized, short-lived access.

**Why this priority**: Documents contain personal data; legacy public URLs and weak authorization are corrected as P0.

**Independent Test**: Attempt downloads as applicant, owning-event organizer (creator/manager/owner), unrelated user, and admin; verify 200/403/404 and non-public URLs.

**Acceptance Scenarios**:

1. **Given** an application with attachments and an authorized actor (the applicant, any organizer of the owning event, or an admin), **When** they download an attachment, **Then** the file is delivered using the stored original filename.
2. **Given** any other authenticated or unauthenticated actor, **When** they request the attachment or the whole-application download, **Then** access is refused (403) or redirects unauthenticated visitors to login; **Given** the file record is missing, **Then** 404 is returned.
3. **Given** any avatar or attachment, **When** inspecting the UI/network, **Then** no public object URL is exposed; access is granted only via an authorization-checked mechanism with expiring links. Avatars are viewable by authenticated users only.

---

### User Story 20 - The entire user-facing experience is primarily Indonesian (Priority: P1)

All screens, labels, buttons, validation messages, flash messages, status labels, dates, and numbers shown to users are primarily in Indonesian, while code identifiers remain English.

**Why this priority**: Explicit product requirement for this version.

**Independent Test**: Run an Indonesian copy audit across all story flows; no English-only user-facing strings remain, and dates/numbers use Indonesian locale formatting.

**Acceptance Scenarios**:

1. **Given** any UI screen for any role or unauthenticated visitor, **When** rendered, **Then** all labels, buttons, headings, empty states, validation errors, and flash messages are in Bahasa Indonesia (application status labels: Menunggu, Wawancara, Diterima, Ditolak; login prompt for recovery: "Lupa kata sandi? Hubungi admin.").
2. **Given** a date, time, or number displayed, **Then** it is formatted for Indonesian locale; interview times include an explicit timezone label (default WIB).
3. **Given** source code, **When** reviewed, **Then** identifiers, comments, and internal errors are English; user-facing strings are Indonesian, with internal error details never leaked.

---

### Edge Cases

- Student is synced but never sets a password; they cannot log in until an admin resends a new 1-hour link.
- Password reset link expires after 60 minutes or is reused; a new link invalidates the previous one, and a newly issued link invalidates older ones.
- Admin sync encounters duplicate NIM/username/email, missing required student fields, malformed CSV rows, or a conflicting organization/admin username or email: skip the row, keep processing, report results with row reasons; an unreadable/invalid file is rejected without changing any account.
- Student in source roster changes name/faculty/program; sync updates identity fields but not avatar, bio, experiences, skills, applications, or block state.
- Student logs in with their username (initially NIM) or added/updated email; changing username detaches the old username from login while NIM remains an academic identifier. Organization/admin usernames and emails are unique normalized identifiers; duplicates are refused.
- Organization's verification is rejected from the queue or verifications page; account is retained, official cleared, re-edit returns it to pending.
- Organization profile is edited while pending/rejected/verified; status transitions as specified; official is preserved only while verified.
- Official status changes (grant/revoke, or organization rejected) immediately change badges, the official-only filter results, and sort position in exploration and recommendations.
- Admin attempts to block or delete the single admin account (themselves) through a forged action; refused server-side. No path may create a second admin account.
- Two concurrent applications for the same user and vacancy; DB uniqueness guarantees one, second returns duplicate error.
- Files uploaded with uppercase extensions or spoofed MIME/header; must actually be PDFs ≤10 MB. Attachment filenames with unusual characters are preserved safely.
- Skill tag differing only in case/whitespace ("figma" vs " Figma "); matches existing tag, no duplicate created. Adding a new tag attaches it immediately but does not offer it as a suggestion to others until 3 distinct users use it on student profiles or vacancy requirements (seeded tags are always suggested).
- Admin blacklists a skill tag already used on profiles and vacancies; the tag is removed from all those links and refused on future use; unblacklisting does not restore removed links, but a seeded tag reappears as a suggestion immediately.
- Vacancy required skill set becomes empty on edit; card shows "no specific skills required" and recommendation rule requires at least one required skill.
- Interview location is a URL vs plain room text; only URL parses as clickable.
- Leaving `interviewing` clears schedule/format/location; returning to interviewing requires all three again.
- Event date is in the past; creating or editing an event to a date before today is rejected with an Indonesian validation error, and applications to any already-past event remain refused server-side.
- Admin permanently deletes a student or organization account; cascades remove profile, experiences, skill links, applications and attachments, password links, organizer memberships, and events created by that account with their vacancies. Attempting to delete the single admin account is refused server-side; organization rejection never triggers this cascade.
- Admin or an organizer deletes a vacancy or event; cascade removes dependent vacancies, applications, attachments, skill links, and organizer links where applicable; unauthorized roles receive 403.
- List page number is beyond the last page or invalid; the server returns an empty page or clamps to a valid page with page controls, never an error.
- Blocked user has existing applications; blocking does not remove them; on their next request they are logged out and see the reason.
- Admin blacklists a skill currently attached to users/vacancies; links are removed and matching recomputes without it. The single admin forgets their password; a person with server access (e.g., a developer) runs the command-line tool to generate the single-use 1-hour reset link.
- Deleted event cascades through vacancies, applications, attachments, and organizer/skill links; files are cleaned up.
- A pending organization somehow reaches an organizer URL or invokes an action endpoint directly; server-side gate refuses both.
- API/action called with invalid IDs or non-existent records; returns safe "not found" without leaking internals.

## Requirements *(mandatory)*

### Functional Requirements

**Accounts, student provisioning, and authentication**

- **FR-001**: System MUST NOT offer student self-registration; student accounts are created/updated only through an admin-uploaded CSV roster exported from the college main database.
- **FR-002**: System MUST provide an admin student-sync page with a downloadable CSV template (NIM, name, optional email, faculty, study program, optional entry year), validate uploaded rows, create missing student accounts/profiles (username initially set to NIM; email set only when provided), update existing ones matched by NIM without overwriting username, email, role, password, avatar, bio, skills, experiences, applications, or block state, report counts (created/updated/skipped) and per-row conflict reasons (including row number), and never delete, block, or reset existing students' passwords or activity. Invalid/conflicting rows MUST be skipped without aborting the rest of the file. No live college-system connection is required.
- **FR-003**: Every account MUST have a unique normalized username (case-insensitive, trimmed; students' username is their NIM initially and may be changed by the student after login; organizations choose a username such as bem.ft; the single admin's username comes from seeder environment configuration), and every non-student account MUST have a unique normalized email. Student NIM MUST be unique (≤15 chars), with name, faculty, study program, optional entry year (1900–2100), and optional unique normalized email that the student may add or change after login. The login screen MUST show exactly one "Username/Email" identifier field and one password field; all roles log in with their username or email plus password.
- **FR-004**: System MUST NOT provide a self-service forgot-password flow; the login UI MUST show a message telling users to contact the admin.
- **FR-005**: Admins MUST be able to issue single-use password links to any active non-admin user; each link expires 60 minutes after issuance, invalidates older unused links, and is displayed copyably to the admin for manual sharing (no password-link email is sent by the system). Students with no password MUST use such a link for first-time access. The single admin account's forgotten-password link MUST be generated via a server command-line tool runnable by whoever has server access (e.g., a developer) using the same single-use 1-hour link rules; no web UI issues admin password links.
- **FR-006**: Following a valid password link MUST allow setting a confirmed password satisfying strength rules, consume the link, and sign the user in to their role dashboard. Expired/invalid/used links MUST show an Indonesian error and perform no change.
- **FR-007**: Organizations MUST self-register with name, trimmed/lower-cased unique username, trimmed/lower-cased unique email, confirmed password, level (`study_program` | `faculty` | `university`), and optional description; registration atomically creates the account and a `pending` organization profile and signs the user in.
- **FR-008**: System MUST NOT implement email verification: no verification emails, verification notices, or verification tokens. Organizations unlock organizer access solely via admin verification; organizations and admins cannot self-change their email or username.
- **FR-009**: All usernames and emails (when present) MUST be normalized (trim + lowercase) for uniqueness and lookups.
- **FR-010**: Login MUST throttle after 5 failed attempts per identifier + client IP with a temporary lockout and wait message.
- **FR-011**: Root `/` MUST redirect to login; unauthenticated visitors may access only login and organization signup; all other routes redirect to login. Successful login routes by role to the respective dashboard; unknown roles get 403.
- **FR-012**: Signed-in users with a block timestamp MUST be logged out on their next request and shown "Akun dinonaktifkan oleh administrator. Alasan: {reason}".
- **FR-013**: Users MUST be able to change their password with current password + confirmed new password, and log out ending the session.
- **FR-014**: Students may change their login username and add/change their login email from their profile; organizations and admins may edit profile fields per FR-018 but cannot self-change their username or email. There is no self-service account deletion; admins edit only their own name/avatar/password (and their own profile as applicable).

**Profiles, experiences, skills**

- **FR-015**: Students MUST view/edit their profile; imported identity fields (NIM, name, faculty, study program) are read-only, while avatar, bio, entry year, login username, and login email (may be added/changed) are editable. Profile and public portfolio pages are visible to any authenticated user, addressed by account ID, username, or NIM, showing avatar/initials, bio, experiences, non-blacklisted skill tags, and academic info.
- **FR-016**: Experiences MUST be available only to students and belong to their student owner: only the owner can create/edit/delete; title is required ≤100 chars and description required. Organizations and admins have no experiences. No organization/date/link fields are added.
- **FR-017**: Avatars MUST be images ≤5 MB, stored privately and viewable by authenticated users only.
- **FR-018**: Organizations MUST be able to edit name, avatar (same rules), level, and description. Saving a `rejected` profile resets verification status to `pending`; saving a `verified` profile keeps `verified` and preserves official status; official is cleared whenever status leaves `verified`.
- **FR-019**: Skill tag names MUST be ≤50 chars, trimmed, and unique case-insensitively across the taxonomy. Only students may hold skill tags on their profiles; organizations and admins hold neither skills nor experiences. Any non-blacklisted tag may be added to a student profile (by the student) or to a vacancy's required skills (by any event organizer); blacklisted tags MUST be refused server-side.
- **FR-020**: There is NO skill approval or suggestion queue. The shared skill tag input (student profile and vacancy required skills) MUST offer up to 10 non-blacklisted suggestion tags matching the typed substring, consisting of seeded common tags plus tags used by at least 3 distinct users (usage on student profiles and vacancy requirements both count), and MUST allow adding any new non-blacklisted tag immediately with trimmed/case-insensitive deduplication and idempotent re-add. New non-seeded tags do not appear as suggestions to others until used by at least 3 distinct users across profiles and vacancies. Common tags MUST be seeded into the database at deployment so suggestions are non-empty from first launch. Normalization/merging is applied centrally in the domain layer.

**Events, vacancies, teams**

- **FR-021**: Organizer features (events, vacancies, team, application review) MUST require either a student account (intentionally admitted as verified) or an organization with `verified` profile; pending/rejected/unprofiled organizations are refused server-side and redirected to the organizer dashboard with an Indonesian explanation.
- **FR-022**: Event creation MUST accept name ≤255, required description, and required event date (day only, today or later; dates before today MUST be rejected on create/edit), and atomically attach the creator as organizer with role `creator`. Events MUST have no self-declared official flag; official status is derived from the creator organization's current official flag (student-created events are never official).
- **FR-023**: Event editing MUST be allowed only to the event's creator or owners (not managers). Event deletion MUST be allowed to any organizer of the event (creator, owner, or manager) and to admins, requires confirmation, and cascades to vacancies, applications, attachments, skill links, and organizer links. Matching failures and unauthorized actions are refused server-side.
- **FR-024**: Events list MUST show events the user organizes newest first with vacancy counts. Event detail MUST show organizers, all vacancies with skills and application counts, and entries appropriate to the viewer's organizer role.
- **FR-025**: Any organizer of an event (creator/owner/manager) MUST be able to create, edit, and delete vacancies with division ≤50, required description, status `OPEN`/`CLOSED`, and optional required skill tags (using the shared tag input of FR-020: any non-blacklisted tag may be added, the 3-user threshold only controls suggestions, and organizer-attached tags count toward the threshold); editing replaces the required-skill set wholesale; vacancy deletion requires confirmation, is available to any organizer of the owning event and admins, and cascades to applications and attachments. Closed vacancies remain editable and deletable by authorized organizers and admins.
- **FR-026**: Team management MUST be visible to all organizers and modifiable only by creator/owner: search requires ≥2 chars and returns at most 5 student/organization non-member candidates matched by name or NIM; add directly as `owner` or `manager`; already-members cannot be re-added.
- **FR-027**: Team creator CANNOT be removed or have their role changed; nobody can remove themselves; non-creator members with role owner/manager can be removed by creator/owner and their role switched between owner and manager only.

**Discovery, applying, dashboards**

- **FR-028**: Explore MUST list only `OPEN` vacancies, support case-insensitive text search over division and event names, AND-combine multiple selected skill filters, and offer an official-only filter. Cards show event, organizer (creator preferred else first owner/organizer), required skills with viewer-owned highlights, "matched / required" count, official badge when applicable, and "no specific skills required" when empty.
- **FR-029**: A vacancy MUST be marked recommended and sorted first when at least one skill is required and the viewer's non-blacklisted skill tags cover ≥50% of required skills. Within each tier (recommended and non-recommended), vacancies of official events MUST sort before non-official vacancies; remaining ties MUST use a stable deterministic order.
- **FR-030**: Vacancy detail MUST show event date, status, division description, required skills (with owned highlights), organizer; show application status, interview details while interviewing, feedback, and attachment downloads if the viewer already applied; show a closed state when CLOSED; refuse organizers of that event; otherwise offer the application form.
- **FR-031**: Applying MUST require at least one PDF ≤10 MB per file; multiple files are allowed with no count/total-size cap; applications start `pending` with one attachment per file preserving original filenames.
- **FR-032**: The server MUST reject applications when the vacancy is not OPEN, the event date is before today, the applicant is an organizer of the owning event, or the user already applied to that vacancy; the per-user-per-vacancy uniqueness MUST be enforced in stored data so concurrent submissions cannot create duplicates. Applications are never edited, withdrawn, or re-submitted after rejection.
- **FR-033**: "Lamaran Saya" MUST list all the student's applications with vacancy/event and current status, linking to vacancy detail.
- **FR-034**: Student dashboard MUST show total and per-status application counts, latest 5 applications, up to 5 OPEN recommendations sharing ≥1 student skill excluding already-applied vacancies ranked by matched-skill count with official events winning ties (with skills prompt when empty), up to 5 future upcoming interviews soonest first, and up to 5 rejected applications with feedback.
- **FR-035**: Organizer applications index MUST list applications to vacancies of events the user organizes newest first; per-vacancy view lists that vacancy's applications newest first.
- **FR-036**: Application detail MUST show applicant snapshot (academic info or "belum dilengkapi", non-blacklisted skill tags, experiences, attachments) and an evaluation form setting status among `pending`/`interviewing`/`accepted`/`rejected` with optional feedback and no transition restrictions.
- **FR-037**: While status is `interviewing`, interview schedule (with timezone, default WIB), format (`online`/`offline`), and location/link (≤2083 chars) are all mandatory; leaving `interviewing` clears all three. Interview location renders as a link only when it parses as URL. Feedback is visible to the applicant.
- **FR-038**: Upcoming interviews MUST be defined identically on student and organizer dashboards: status `interviewing`, schedule in the future, soonest first, max 5.
- **FR-039**: Organizer dashboard MUST show pending/rejected banners for unverified organizations, and for verified organizations/students: level, verified-since, total events, open vacancies, total applications, funnel per status (highlight "needs review" when pending > 0), own events with role/vacancy/applicant counts and past-event marking, upcoming interviews max 5, and collaborators max 5.

**Admin moderation**

- **FR-040**: Admin dashboard MUST show counts (students, organizations, official vs non-official events, total applications, total vs blacklisted skill tags) and the pending organization verification queue showing the oldest 5 items oldest first with inline approve/reject.
- **FR-041**: Organization verification rejection MUST have one unified semantics everywhere (dashboard queue, verifications page, any action): set status `rejected`, clear verified-at and official, keep the account, and allow re-application by profile edit returning to `pending`. Approval sets `verified` + verified-at. No admin reject may delete an account.
- **FR-042**: Verifications page MUST list all pending organization profiles newest first with account name, registration date, level label, description truncated at 150 chars, and approve/reject actions, paginated 10 per page. A dedicated admin "Organisasi" page MUST list all organizations (pending, verified, rejected) with search/filter by status, name, and level, verification actions, and official-status controls for verified organizations, paginated 10 per page.
- **FR-043**: Admins MUST be able to grant/revoke `official` status only on verified organizations from the "Organisasi" page; official is cleared whenever an organization is no longer verified; event/vacancy badges are derived from current creator-organization official status.
- **FR-044**: Skills management MUST support search; sorting by name, student usage count, vacancy count, or last updated; active vs blacklisted filtering; blacklist (which removes the tag from all student profiles and vacancy requirements and blocks future use) and unblacklist (available for future use, does not restore removed links, and makes a seeded tag reappear as a suggestion immediately); and a paginated list (10 per page). Common skill tags MUST be seeded at deployment. Skill tag names are normalized case-insensitively and deduplicated; the 3-user suggestion threshold counts distinct users across both student profiles and vacancy requirements.
- **FR-045**: Users management MUST present separate active and blocked lists, paginated 10 per page; search by name, username, email, NIM, or organization level; role filter all/student/organization/admin; block requires reason ≤255 chars and sets blocked-at + reason; unblock clears both. Blocking leaves the user's events, applications, and files intact. Actions MUST refuse blocking or deleting the single admin account and the admin account is excluded from actionable lists server-side as well as UI.
- **FR-046**: Admins MUST be able to trigger a password reset link for an active non-admin user from user management (per FR-005). The single admin account's forgotten-password link is generated only via the server command-line tool, which anyone with server access (e.g., a developer) can run, not from user management.
- **FR-047**: Admins MUST have a read-only audit log view listing entries newest first in Indonesian, paginated 10 per page, covering organization verification decisions, official grants/revocations, skill blacklist/unblacklist, user block/unblock and permanent deletion, admin event/vacancy deletion, organizer event/vacancy deletion, password link issuance, student sync runs, and application status/feedback changes.

**Files and downloads**

- **FR-048**: Attachment files MUST be private, stored outside public access, and retrievable only through authorization checks that permit the applicant, any organizer of the owning event, or an admin; unauthorized roles receive 403 (unauthenticated redirect to login), missing files 404, downloads use original filenames. Whole-application download follows the same authorization.
- **FR-049**: Attachments MUST be PDFs ≤10 MB each; application deletion (via vacancy/event cascade) MUST remove attachment files.
- **FR-050**: Avatars MUST be served privately to authenticated users; no public URLs for avatars or application documents.

**Cross-cutting**

- **FR-051**: All user-facing content (UI labels, buttons, messages, validation errors, flash messages, status labels) MUST be primarily Bahasa Indonesia; code/identifiers stay English; internal errors never leak. Email addresses are used only for login and information records, never for sending messages.
- **FR-052**: Dates, times, and numbers MUST use Indonesian locale formatting; interview times MUST include an explicit timezone label, with WIB default.
- **FR-053**: Every protected route and mutation MUST verify session, role, and resource ownership server-side; all rules (closed/past event, own-event, admin protection, profile uniqueness, verification gate, team protections, file authorization) MUST be enforced in the domain/server layer, not only UI.
- **FR-054**: The system MUST enforce data integrity with persistent constraints: unique normalized username, unique normalized email when present, unique NIM, at most one student profile and one organization profile per account, unique (user, vacancy) application, unique (event, user) organizer, unique normalized skill name, and single active password link per user (older ones invalidated).
- **FR-055**: Deleting an event MUST cascade to its vacancies, applications, attachments, skill links, and organizer links; deleting a vacancy cascades to its applications/attachments; blacklisting a skill removes its profile/vacancy links; permanently deleting a user account cascades to its profiles, experiences, skill links, applications and attachment files, password links, organizer memberships, and events it created (with their vacancies).
- **FR-056**: Every mutation MUST validate inputs server-side and return safe success/error outcomes; no raw data-layer errors or stack traces are shown.
- **FR-057**: Deleted legacy dead functionality MUST NOT be resurrected: no demo/counter pages, no unrouted sample vacancy endpoint, no self-declared event official flag, no legacy mirrored single-file pointer (attachments are the single source of truth), no self-service account deletion UI, no admin rejection-as-delete behavior, and no skill approval/suggestion queue.
- **FR-058**: Role-specific navigation MUST be shown: student (dashboard, explore, my applications, profile), organization (dashboard, events, applications, profile), admin (dashboard, organizations, student sync, users, skills, verifications, events, vacancies, audit log); students who organize events also get access to the events area while keeping the student dashboard as landing; profile is common.
- **FR-059**: Every collection list (explore vacancies, events, event-detail vacancy list, profile experiences, team members, application index/per-vacancy lists, my applications, active/blocked users, organizations, verifications, skills, sync history, audit log) MUST be paginated server-side with 10 items per page and page controls; fixed top-5 dashboard/queue lists and the 5-result team search remain capped as specified. Invalid or out-of-range page numbers MUST resolve safely without error.
- **FR-060**: The single admin MUST be superadmin and able to permanently delete any non-admin student or organization account from user management after confirmation, with the cascade in FR-055; organization rejection remains a separate action that never deletes. Attempts to delete or block the single admin account MUST be refused server-side, and successful deletions are audited. Admins and organizers can delete events and vacancies per FR-023 and FR-025; past-dated event creation/editing is refused.
- **FR-061**: The application MUST have exactly one admin account. It MUST be created by a deployment seeder using username, email, and password supplied through environment variables; no UI or action may create another admin account.

### Key Entities *(include if feature involves data)*

- **User (Account)**: unique ID, name ≤255, unique normalized username (students initially use NIM and may change it; organizations choose a username; the single admin username comes from seeder env configuration), unique normalized email (nullable/optional for students until added; required for organizations/admins; used for login and records only), hashed password (unset until first set for imported students), fixed role (`student` | `organization` | `admin`), private avatar, blocked-at timestamp + block reason (≤255), timestamps.
- **StudentProfile** (1 per student account): unique NIM ≤15, faculty ≤100, study program ≤100, entry year 1900–2100 nullable, bio, last-synced timestamp, account reference.
- **OrganizationProfile** (1 per organization account): level (`study_program` | `faculty` | `university`), optional description, verification status (`pending` | `verified` | `rejected`), verified-at, official boolean (only while verified), account reference.
- **StudentSyncRun**: admin actor, started/completed timestamps, created/updated/skipped/failed counts, conflict details.
- **Experience**: student owner, title ≤100, required description, timestamps; students only.
- **Skill**: trimmed case-insensitively unique name ≤50, blacklisted flag, seeded flag (common tags seeded at deployment), timestamps.
- **UserSkill**: unique link student ↔ skill; only students hold skills, and a tag is suggested to others when seeded or used by at least 3 distinct users across student profiles and vacancy requirements.
- **Event**: name ≤255, required description, required date (day only, today or future), creator/organizers, vacancies; official status derived from creator organization, not stored as a self-declared field.
- **EventOrganizer**: unique link event ↔ user with role (`creator` | `owner` | `manager`); exactly one creator at creation.
- **Vacancy**: owning event, division ≤50, required description, status (`OPEN` | `CLOSED`), required-skill links, timestamps.
- **VacancyApplication**: unique per (applicant, vacancy), status (`pending` | `interviewing` | `accepted` | `rejected`), interview scheduled-at + timezone, format (`online` | `offline`), location/link ≤2083, feedback text, timestamps. No legacy single-file URL field.
- **DocumentAttachment**: application, private stored-file reference, original filename, MIME type, size (PDF, ≤10 MB), timestamps.
- **PasswordResetToken**: user, token hash, issued-by admin, expires-at (issuance + 1 hour), used-at, timestamps; issuing a new one invalidates older unused tokens.
- **AuditLogEntry**: actor user, action, target type + ID, metadata (including previous/new application status), timestamp; append-only.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A newly synced student can go from receiving the admin password link to signing in with their username (initially NIM) and landing on their dashboard in under 2 minutes, with 100% of expired/reused/invalidated links rejected; after changing username or adding an email, the new identifier works for login.
- **SC-002**: No student account can be created through any self-registration path; 100% of student accounts originate from admin sync or admin actions, and sync conflict rows are reported without aborting the batch.
- **SC-003**: 100% of attempts by pending/rejected organizations to create events, vacancies, manage teams, or review applications are blocked server-side, including direct action calls.
- **SC-004**: Organization rejection never deletes an account: 0 accounts deleted via any reject path, and rejected organizations can return to `pending` by editing their profile.
- **SC-005**: Under concurrent duplicate submissions, at most one application exists per user and vacancy (0 duplicate records), and closed-vacancy/past-event/own-event submissions are rejected 100% of the time.
- **SC-006**: 100% of unauthorized attachment/avatar access attempts return 403/redirect, and no public file URL is reachable; authorized downloads preserve original filenames.
- **SC-007**: 100% of admin moderation actions, official changes, student syncs, password-link issuances, and application status/feedback changes appear in the audit log within the same request.
- **SC-008**: A complete Indonesian copy audit of all roles' screens finds zero English-only user-facing strings; date/number formatting and interview timezone labels are consistent.
- **SC-009**: A submitted valid application (≥1 PDF ≤10 MB) is visible to the student and all organizers of the event immediately after submission, and invalid files/types/sizes are rejected before any record is saved.
- **SC-010**: Interview state rules hold 100% of the time: status `interviewing` without all three required fields is rejected; leaving `interviewing` always clears schedule, timezone, format, and location; the same upcoming-interview set and order appears on both student and organizer dashboards.
- **SC-011**: 5 failed login attempts trigger throttling 100% of the time; blocked users are logged out on their next request and see the stored reason.
- **SC-012**: Admin block/protect actions refuse blocking or deleting the single admin account 100% of the time even when invoked outside the UI, and no path can create a second admin account.
- **SC-013**: Every collection list returns at most 10 items per page with usable page controls, and out-of-range pages never produce an error; fixed top-5 queues/search limits remain unchanged.
- **SC-014**: Admin deletion of a non-admin account removes its profile, experiences, skill links, applications/attachments, password links, organizer memberships, and created events with vacancies in the same operation; organization rejection deletes 0 accounts.
- **SC-015**: 100% of event create/edit attempts with a date before today are rejected; all accepted event dates are today or later.

## Assumptions

- **Student data source and sync**: The college main database is integrated through an admin-managed file import — the admin uploads a CSV roster (with a downloadable template) exported from the college system; there is no live per-login lookup, direct database connection, or scheduled automatic pull. The CSV provides NIM, name, optional email, faculty, study program, and optionally entry year; admins see a result summary with per-row conflict reasons.
- **Student identity fields are trusted from the source**: NIM, name, faculty, and study program are read-only for students; students may edit avatar, bio, entry year, login username, and login email (adding an email if absent). Corrections to academic identity are handled by the college database/admin, not by self-editing.
- **Login identifiers**: every role signs in through one "Username/Email" field plus password. Students' username is initially their NIM; they may change it and add or change an email after login, and either identifier works for login. Organizations choose a unique username (e.g., bem.ft, hmti_ft) and email and can log in with either; they cannot self-change their username or email. The single admin's username, email, and password are set by the seeder from environment variables and cannot be self-changed.
- **Email usage**: email addresses are used only as login identifiers and information records; the system sends no emails.
- **Single admin and seeder**: exactly one admin account exists throughout the application, created by a deployment seeder using username, email, and password from environment configuration. No UI, action, or self-registration path can create additional admins.
- **First-time access**: imported students have no usable password until the admin generates a password link. The system shows the link to the admin to copy and share manually; the link expires after 60 minutes. Submitting a new password signs the student in.
- **No self-service password recovery for any role**: users see "Lupa kata sandi? Hubungi admin." and must request an admin-issued link. Admins can generate links for active non-admin users; the single admin account's forgotten-password link is generated via a server command-line tool runnable by whoever has server access (e.g., a developer), using the same 1-hour single-use rules.
- **Email verification removed**: no email verification emails, notices, tokens, or verified-at state exist; accounts are usable immediately after registration/password setup, and organizations are gated solely by admin verification. Students manage their login email from their profile; organizations and admins cannot self-change email or username.
- **Students as organizers**: intentionally allowed to create, manage, and delete events, vacancies, teams, and reviews under the same rules as verified organizations, without a verification gate; students' landing page remains the student dashboard and navigation exposes their events. Student-created events are never official.
- **Superadmin management**: the single admin has full management CRUD across the platform, including explicit permanent deletion of non-admin user accounts and deletion of any event or vacancy; the admin account cannot be deleted or blocked, and no second admin can be created. Organization rejection is never a delete.
- **Vacancy and event deletion**: organizers (creator/owner/manager) can delete events they organize and vacancies within their events with confirmation and cascade; admins can delete any event or vacancy. This includes student organizers.
- **Official organizations**: an admin-assigned trust badge distinct from verification. Only verified organizations can be official; official is lost when an organization is rejected and can be revoked by an admin. Event official status is derived from the creator organization's current official status (no self-declared event official flag). Official events are badged, sorted ahead of non-official events within the same recommendation tier in exploration and win dashboard recommendation ties, and students can filter exploration to official-only.
- **Unified rejection**: all rejection paths keep the account, set status `rejected`, clear verified-at and official, and allow re-application by profile edit. Verified profile edits keep verified status per legacy behavior (no re-review of level/description changes).
- **Skill tags**: free-form tags (like Fiverr tags), deduplicated case-insensitively, with no approval queue. Only students own skill tags and experiences; event organizers can attach any non-blacklisted tag to vacancy requirements with the same input. A tag appears as a suggestion to other users only when it is seeded or used by at least 3 distinct users, counting usage on both student profiles and vacancy requirements. Common tags are seeded at deployment. Admin blacklisting removes existing profile/vacancy links and blocks future use; unblacklisting does not restore removed links, but a seeded tag reappears as a suggestion immediately.
- **Password strength**: standard minimum strength rules (length ≥8, mixed characters) apply to registration and password-set flows, per legacy "strength rules applied".
- **Interview timezone**: interviews store an explicit timezone; UI defaults to and labels WIB; schedule must be in the future to appear in "upcoming".
- **Past events disallowed**: event dates must be today or later on create and edit; past-dated events cannot be created or moved into the past. Applications to any event that has since become past are still refused server-side; existing applications remain viewable.
- **Notifications**: the system sends no emails at all — email addresses are only login identifiers and information records. Password links are copyable links shared manually by the admin, and there are no verification or application/status/interview notifications, matching legacy §8 and keeping scope bounded.
- **Private storage**: all application documents and avatars are private objects; authorized downloads use short-lived access. "Whole-application download" delivers all attachments of an application under the same authorization.
- **Pagination**: all collection lists are paginated server-side at 10 items per page with page controls; fixed top-5 dashboard/queue lists and the 5-result team search remain capped. Lists are no longer loaded in full like the legacy application.
- **Dropped legacy dead code**: sample vacancy endpoint, demo pages, legacy email-change and self-account-deletion components, legacy admin event/vacancy delete helpers, and legacy application file pointer are not carried into the rewrite; admin event/vacancy deletion is implemented fresh in the new admin management pages.
- **Out of scope (deferred)**: application withdrawal/editing/re-application, vacancy quotas/deadlines, richer event fields (location/time/banner/draft), past-dated event creation, interview rounds/panel management, status state machines, team invitations with acceptance/ownership transfer, organization evidence upload, NIM verification against an external registry, portfolio privacy controls, ANY/ALL skill filter toggle and advanced filters, CSV export/bulk review actions, and in-app/email notifications.
- **Single primary UI language**: Bahasa Indonesia is the primary and fallback language; no localization framework/multi-language switcher is required, though copy should be structured so it can be extracted later.
