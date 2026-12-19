<!--
Sync Impact Report
==================
Version change: 1.2.0 → 2.0.0 (MAJOR)
Modified principles:
  - III. Server-First Mutations & Standardized Action Contract
    (added narrowly scoped, authorized read-only binary file-delivery
    Route Handler exception under src/app/api/files/ and
    src/app/api/applications/)
  - VIII. Serverless-Safe Storage
    (added authorization-checked, non-caching server route streaming
    alternative to signed download URLs; no public object URLs exposed)
Added principles: None
Added sections: None
Modified sections: None
Removed sections: None
Deferred items: None
-->

# Silk ULM Constitution

## Core Principles

### I. Architecture & Folder Isolation (NON-NEGOTIABLE)

The application MUST use the Next.js App Router under `src/app/`. Code MUST be separated by
responsibility: shared UI primitives in `src/components/ui/` (shadcn/ui), shared utilities, clients,
and helpers in `src/lib/`, and shared types in `src/types/`. Feature-specific components, Server
Actions, hooks, and types MUST be co-located by feature/domain (for example
`src/features/<feature>/`). A feature MUST NOT import from another feature's internals; shared code
MUST be promoted to `src/lib/`, `src/components/ui/`, or `src/types/` via review. React Server
Components MUST be the default; client components MUST opt in explicitly with `"use client"` and
keep their boundary minimal.

Rationale: clear ownership and co-location let five developers work concurrently without merge
conflicts or accidental coupling.

### II. TypeScript Strict Mode & Validation (NON-NEGOTIABLE)

All application code MUST be TypeScript with `strict: true` in `tsconfig.json`; `any` MUST NOT be
used. Runtime input validation MUST use Zod at every trust boundary. Forms MUST use React Hook Form
with Zod resolvers on the client, and Server Actions MUST re-validate inputs with Zod on the server
rather than trusting client validation.

Rationale: strict typing plus shared Zod schemas eliminate untyped data flows and keep client/server
validation consistent.

### III. Server-First Mutations & Standardized Action Contract (NON-NEGOTIABLE)

All internal data mutations MUST use Next.js Server Actions marked with `"use server"` and validated
with Zod. Route Handlers under `src/app/api/` MUST be used only for external webhooks or
third-party callbacks, except for a narrowly scoped, documented read-only binary-delivery
exception: authenticated GET Route Handlers under `src/app/api/files/` and
`src/app/api/applications/` MAY stream attachment, whole-application ZIP, and avatar bytes when
required HTTP status/header semantics (200/302/403/404, original filename, private caching) cannot
be delivered by a Server Action. Such handlers MUST perform server-side authorization on every
request, MUST NOT mutate application data, and MUST be justified in the feature plan's Complexity
Tracking table. Every Server Action MUST return the discriminated contract
`{ success: true, data: T } | { success: false, error: string }`. Server Actions MUST NEVER leak raw
database exceptions, stack traces, or internal error details to the client; errors MUST be mapped to
safe user-facing messages.

Rationale: one mutation path and one result contract make server mutations auditable, predictable,
and safe to consume.

### IV. Authentication & Authorization (NON-NEGOTIABLE)

Authentication MUST use Supabase Auth via `@supabase/ssr`. Role-based access control MUST be
enforced on the server through middleware and per-action role checks inside Server Actions. Client
checks MUST NOT be treated as security boundaries; every protected route and mutation MUST verify
the session and required role server-side before executing.

Rationale: server-enforced RBAC prevents privilege escalation even when clients are compromised.

### V. Database Schema Management & Connection Pooling (NON-NEGOTIABLE)

The database MUST be Supabase (PostgreSQL) accessed through Prisma ORM using
`prisma/schema.prisma`. All schema changes MUST be made in `prisma/schema.prisma` and accompanied by
committed Prisma migrations; ad hoc schema edits outside migrations MUST NOT be used. Queries MUST
use Prisma's type-safe client.

Because the application runs in a serverless environment, Prisma MUST connect through Supabase's
Supavisor connection pooler in two explicitly separated roles:

- `DATABASE_URL` MUST be the pooled Supavisor connection on port `6543` with `?pgbouncer=true`
  appended. It MUST be the connection used by the runtime Prisma client for all application queries.
- `DIRECT_URL` MUST be the direct (non-pooled) connection on port `5432`. It MUST be used only by
  Prisma Migrate and schema/introspection commands, and MUST NOT be used by runtime query paths.

`prisma/schema.prisma` MUST declare both `url = env("DATABASE_URL")` and
`directUrl = env("DIRECT_URL")` in the datasource block. Migrations MUST NOT be executed against the
pooled port `6543` connection. Neither connection string may be committed.

Rationale: serverless functions open many short-lived connections; Supavisor pooling prevents
connection exhaustion, while a distinct direct connection keeps migrations deterministic and avoids
pgbouncer-incompatible statements.

### VI. Styling with Tailwind CSS & shadcn/ui

All styling MUST use Tailwind CSS utility classes and project design tokens, with shared components
from `src/components/ui/` (shadcn/ui) reused before creating new primitives. Arbitrary CSS files and
inline `style` props MUST NOT be added unless a documented technical constraint requires them.
Feature component variants MUST remain consistent with the shared palette and accessibility
standards.

Rationale: a single styling system keeps the UI coherent and prevents divergent CSS strategies.

### VII. npm Package Management

Dependencies MUST be installed and managed with `npm` only. Only `package-lock.json` is committed;
yarn, pnpm, or bun lockfiles MUST NOT be added. New production dependencies MUST be justified in the
pull request and kept minimal. Scripts MUST be run through `npm run <script>`.

Rationale: a single lockfile and toolchain eliminates environment drift and conflicting lockfile
changes across the team.

### VIII. Serverless-Safe Storage (NON-NEGOTIABLE)

The deployment target is Vercel, whose filesystem is ephemeral and non-writable for persistence.
Application code MUST NOT write to the local disk, either at runtime or during request handling;
this includes `fs` write operations, temporary upload directories, and writes under `public/`,
`.next/`, or `/tmp` that are expected to survive beyond the current invocation.

All file and image uploads MUST be stored in Supabase Storage and accessed through the Supabase
client. Upload paths, bucket names, and access policies MUST be defined explicitly, and private
assets MUST be served via signed URLs rather than public links, or alternatively streamed by
authorization-checked, non-caching server route handlers under the Principle III read-only
binary-delivery exception using the server-only Supabase client after application-level
authorization. No public object URL MAY be exposed; route-served responses MUST set
`Cache-Control: private, no-store`. Any persisted binary or blob content MUST be referenced by a
stored URL or storage key, never by a local file path.

Rationale: serverless invocations do not share disk state and may run on different instances, so
disk-persisted files are silently lost; a single managed object store keeps uploads durable and
access-controlled.

## Naming & Code Conventions

- Files and folders MUST use `kebab-case`.
- React components and TypeScript types MUST use `PascalCase`.
- Functions, variables, and Server Actions MUST use `camelCase`.
- Server Action files MUST declare `"use server"` at the top of the module.
- Zod schemas SHOULD live near the feature they validate and be reused by both client forms and
  Server Actions.
- Import boundaries MUST follow the folder isolation rules in Principle I.

## Development Workflow & Quality Gates

- Definition of Done: `npm run lint` and `npm run build` MUST pass with zero errors before any pull
  request is merged.
- Build gate: `npm run build` MUST succeed locally on the contributor's machine before a pull
  request is merged to `main`. A merge to `main` with a failing or unverified build MUST NOT occur,
  and pre-existing failures MUST be fixed rather than bypassed.
- Git workflow: contributors MUST NEVER push directly to `main`. Work MUST be done on
  `feat/<feature-name>` or `fix/<issue-name>` branches and MUST receive at least one teammate PR
  review before merging.
- Database changes MUST include updated `prisma/schema.prisma` and committed migrations in the same
  pull request.
- Shared changes (`src/lib/`, `src/components/ui/`, `src/types/`, root configuration) require review
  and MUST keep public contracts backward compatible.
- Environment secrets MUST NOT be committed; local configuration uses `.env.local` with documented
  example variables.

## Deployment & Hosting Constraints

- Hosting: the application MUST be deployable to Vercel as a serverless environment. Code MUST NOT
  assume a long-lived process, in-memory state across invocations, background workers, or a
  persistent local filesystem.
- Database connections: runtime queries MUST use the pooled `DATABASE_URL` (Supavisor, port `6543`,
  `?pgbouncer=true`); Prisma Migrate and introspection MUST use `DIRECT_URL` (port `5432`), per
  Principle V.
- Storage: all file and image uploads MUST use Supabase Storage; local disk writes are forbidden,
  per Principle VIII.
- Environment configuration: deployment variables (`DATABASE_URL`, `DIRECT_URL`, Supabase URL and
  keys) MUST be configured in the Vercel project settings and MUST NOT be committed to the
  repository.
- Build gate: `npm run build` MUST succeed locally before any pull request is merged to `main`, per
  the Development Workflow & Quality Gates section.

## Governance

This constitution supersedes conflicting local practices and ad hoc conventions. Amendments MUST be
proposed via pull request containing the rationale, an updated Sync Impact Report, and a version
bump following semantic versioning: MAJOR for incompatible governance or principle removals and
redefinitions, MINOR for new principles or materially expanded guidance, PATCH for clarifications
and wording fixes. All pull requests MUST verify compliance with these principles; any deviation
MUST be explicitly justified in review. Stack or architecture changes MUST be recorded by amending
this constitution before implementation.

**Version**: 2.0.0 | **Ratified**: 2026-12-16 | **Last Amended**: 2026-12-19
