<!--
Sync Impact Report
==================
Version change: 1.0.0 → 1.1.0 (MINOR)
Modified principles:
  - I. TypeScript Strict Mode → II. TypeScript Strict Mode & Validation
  - II. Next.js App Router First → absorbed into I. Architecture & Folder Isolation
  - III. Feature-Based Folder Isolation → I. Architecture & Folder Isolation
  - IV. Tailwind CSS and Shared UI Components → VI. Styling with Tailwind CSS & shadcn/ui
  - V. npm Package Management → VII. npm Package Management
Added principles:
  - III. Server-First Mutations & Standardized Action Contract
  - IV. Authentication & Authorization
  - V. Database Schema Management
Added sections:
  - Naming & Code Conventions (replaces generic Technology Constraints)
  - Development Workflow & Quality Gates (replaces Development Workflow & Collaboration)
Removed sections: Technology Constraints, Development Workflow & Collaboration (superseded)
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
third-party callbacks. Every Server Action MUST return the discriminated contract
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

### V. Database Schema Management (NON-NEGOTIABLE)

The database MUST be Supabase (PostgreSQL) accessed through Prisma ORM using
`prisma/schema.prisma`. All schema changes MUST be made in `prisma/schema.prisma` and accompanied by
committed Prisma migrations; ad hoc schema edits outside migrations MUST NOT be used. Queries MUST
use Prisma's type-safe client.

Rationale: a single schema source with committed migrations produces readable diffs and reproducible
database state across environments.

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
- Git workflow: contributors MUST NEVER push directly to `main`. Work MUST be done on
  `feat/<feature-name>` or `fix/<issue-name>` branches and MUST receive at least one teammate PR
  review before merging.
- Database changes MUST include updated `prisma/schema.prisma` and committed migrations in the same
  pull request.
- Shared changes (`src/lib/`, `src/components/ui/`, `src/types/`, root configuration) require review
  and MUST keep public contracts backward compatible.
- Environment secrets MUST NOT be committed; local configuration uses `.env.local` with documented
  example variables.

## Governance

This constitution supersedes conflicting local practices and ad hoc conventions. Amendments MUST be
proposed via pull request containing the rationale, an updated Sync Impact Report, and a version
bump following semantic versioning: MAJOR for incompatible governance or principle removals and
redefinitions, MINOR for new principles or materially expanded guidance, PATCH for clarifications
and wording fixes. All pull requests MUST verify compliance with these principles; any deviation
MUST be explicitly justified in review. Stack or architecture changes MUST be recorded by amending
this constitution before implementation.

**Version**: 1.1.0 | **Ratified**: 2026-12-16 | **Last Amended**: 2026-12-16
