# Interface Contract: Files, Storage, and Student Roster CSV

**Feature**: 001-committee-recruitment-platform | **Date**: 2026-12-17

## Private Storage Buckets

| Bucket | Public? | Path convention | Allowed content |
|--------|---------|-----------------|-----------------|
| `avatars` | No (private) | `avatars/{userId}/{uuid}.{ext}` | JPEG/PNG/WebP/GIF image, ≤5 MB per upload; server validates magic bytes + size |
| `application-attachments` | No (private) | `application-attachments/{userId}/{uuid}.pdf` (upload ticket staging; linked to application on commit) | PDF (`%PDF-` magic bytes), ≤10 MB per file; multiple files allowed per application with no count/total-size cap |
| `rosters` | No (private) | `rosters/{adminUserId}/{uuid}.csv` | Admin roster CSV, UTF-8; practical size limit ≤10 MB |

Rules:
- Buckets are created via migration/setup script or documented Supabase dashboard step with RLS
  denying all direct client SELECT; only server service-role access after app authorization.
- DB stores storage keys, never local paths or public URLs.
- No `fs` writes by application code (Constitution VIII). All parsing/validation happens in memory.
- Old avatar objects are deleted best-effort after successful replacement.
- Storage objects for deleted applications/events/vacancies/users are removed best-effort after the
  DB transaction commits; failures are logged; DB remains source of truth.

## Upload Ticket Flow

1. Client calls Server Action `createUploadTicket({ purpose, filename, size, mimeType })`:
   - Authenticate/authorize purpose (avatar: any signed-in user for self; application_attachment:
     student with a valid target vacancy context or authenticated student; roster: admin).
   - Enforce per-file size/MIME pre-checks and return a short-lived Supabase Storage signed upload
     URL plus `storageKey` under the actor-scoped path. No DB record is created yet.
2. Client uploads bytes directly to private Storage (bypasses Vercel body limit; no total-size cap
   beyond per-file rules).
3. Client calls the consuming mutation (`updateAvatar`, `submitApplication`, `runStudentSync`) with
   storage keys. The action re-authorizes, fetches metadata/bytes from Storage, verifies actual
   content (magic bytes, size, CSV parse) and commits DB records. Any failure removes the uploaded
   objects and saves nothing. Duplicate application race rolls back DB transaction and cleans up
   newly uploaded objects.

## Authorized Download Routes (read-only, documented deviation)

| Route | Authorization | Success | Unauthenticated | Unauthorized | Missing |
|-------|---------------|---------|-----------------|--------------|---------|
| `GET /api/files/attachments/[attachmentId]` | Applicant of application, any organizer (creator/owner/manager) of owning event, or admin | 200 `application/pdf`, `Content-Disposition: attachment; filename*=UTF-8''<encoded original filename>`, `Cache-Control: private, no-store` | 302 to `/login` | 403 | 404 if attachment row or Storage object missing |
| `GET /api/applications/[applicationId]/download` | Same as attachment | 200 `application/zip` containing all attachments with original filenames; `Content-Disposition` filename e.g. `lamaran-{applicationId}.zip` | 302 to `/login` | 403 | 404 |
| `GET /api/files/avatars/[userId]` | Any authenticated user | 200 image bytes, `Cache-Control: private, no-store` (or safe 404 if no avatar) | 302 to `/login` | 403 | 404 if absent |

- No public or signed object URLs are exposed; responses stream/fetch bytes server-side from private
  Storage using the service-role client after app-level authorization.
- Unusual filenames are preserved in DB and encoded safely per RFC 5987 in the header.
- Avatars rendered via `/api/files/avatars/{userId}` with initials fallback; no `public/` avatar
  paths.
- Missing/invalid IDs return safe 404 responses without internal details.

## Student Roster CSV Contract

Static template: `public/templates/student-roster-template.csv`
Headers (exact names, header-order tolerant on upload):

```csv
nim,name,email,faculty,study_program,entry_year
2410817110001,Contoh Mahasiswa,contoh@student.ulm.ac.id,Fakultas Teknik,Teknik Informatika,2024
```

Column rules:
| Column | Required | Rule |
|--------|----------|------|
| `nim` | yes | Trimmed; 1–15 chars; unique per student (and must not collide with any account username) |
| `name` | yes | Trimmed; 1–255 chars |
| `email` | no | If non-empty: trimmed/lowercased, valid email format, unique across accounts |
| `faculty` | yes | Trimmed; 1–100 chars |
| `study_program` | yes | Trimmed; 1–100 chars |
| `entry_year` | no | If non-empty: integer 1900–2100 |

Behavior:
- File must be valid UTF-8 (BOM tolerated), parseable CSV with required headers; unreadable/invalid
  file rejected entirely with no account changes (record failed sync run/audit).
- Each data row is validated and processed independently. Errors and conflicts (invalid/missing
  fields, malformed row, duplicate NIM/username/email against DB or an earlier accepted row in the
  same file, NIM/email matching an organization/admin account) skip only that row and add
  `{ rowNumber, reason }` (row numbers are 1-based physical data rows, header excluded; Indonesian
  reason). Other valid rows still process.
- New student: creates Supabase Auth user with synthetic `authEmail`
  `nim-<lowercase nim>@students.silk-ulm.invalid`, no password, `email_confirm: true`; creates `User`
  (username = normalized NIM, role student, `email` from CSV if provided) and `StudentProfile`
  (NIM, faculty, studyProgram, entryYear, lastSyncedAt). Compensation deletes auth user if DB tx
  fails.
- Existing student matched by NIM: updates `User.name` and `StudentProfile.faculty`,
  `studyProgram`, `entryYear` (when column non-empty), `lastSyncedAt`; never touches username,
  email/authEmail, role, password, avatar, bio, skills, experiences, applications, or block state.
  If the row's email belongs to another account → skip row conflict; otherwise ignore row email for
  existing accounts (never overwrite).
- Students absent from the uploaded roster are never deleted, blocked, or reset. Rostered emails are
  stored for login and information records only; the system sends no email.
- Result summary returned and persisted in `StudentSyncRun`: `created`, `updated`, `skipped`,
  `failed`, and `conflicts[]`; history paginated 10. Audit entry `student_sync.completed` written
  in the same request with counts and filename.
