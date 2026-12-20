# SILK ULM — Sistem Rekrutmen Kepanitiaan

Single Next.js 16 App Router application (TypeScript strict, Prisma ORM, Supabase Auth & Private Storage, Tailwind CSS v4, shadcn/ui) deployed to Vercel serverless.

## Prerequisites

- Node.js 20.9+ and `npm` (only `npm` / `package-lock.json` is supported)
- A Supabase project with:
  - Pooled Postgres connection (`DATABASE_URL`, Supavisor port `6543` with `?pgbouncer=true`) for runtime queries
  - Direct Postgres connection (`DIRECT_URL`, port `5432`) for Prisma Migrate and introspection only
  - Supabase Auth configured with public signups disabled and no confirmation/recovery emails sent
  - Private Storage buckets: `avatars`, `application-attachments`, and `rosters` (no public bucket policies)

## Environment Setup

Copy `.env.example` to `.env.local` (never commit `.env.local` or secrets) and configure:

```dotenv
DATABASE_URL="postgresql://...:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://...:5432/postgres"
NEXT_PUBLIC_SUPABASE_URL="https://<project-ref>.supabase.co"
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="<publishable-key>"
SUPABASE_SECRET_KEY="<service-role-secret-key>"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
SEED_ADMIN_NAME="Admin SILK"
SEED_ADMIN_USERNAME="admin"
SEED_ADMIN_EMAIL="admin@example.com"
SEED_ADMIN_PASSWORD="<strong-password>"
```

## Setup & Database Commands

```bash
npm install
npm run db:generate        # Generate Prisma Client
npm run db:migrate         # Apply Prisma migrations via DIRECT_URL (port 5432)
npm run db:seed            # Idempotently seed the single admin (SEED_ADMIN_*) + common skill tags
npm run dev                # Start local Next.js dev server on http://localhost:3000
```

## Admin Forgotten-Password CLI

Admin password recovery is server-CLI only (no web UI issues admin reset links and no email is sent):

```bash
npm run admin:reset-link
```

This invalidates any prior active admin reset token, creates a 1-hour single-use token, records a `password_link.issued` audit entry, and prints a copyable `/reset-password/<token>` URL.

## Quality Gates & Testing

```bash
npm run lint               # ESLint (must pass with 0 errors)
npm run build              # Production Next.js build + strict TypeScript check
npm run test               # Vitest unit & integration test suite
npm run test:e2e           # Playwright end-to-end tests (requires running app + test DB)
```

For full manual acceptance scenarios, see `specs/001-committee-recruitment-platform/quickstart.md`.
