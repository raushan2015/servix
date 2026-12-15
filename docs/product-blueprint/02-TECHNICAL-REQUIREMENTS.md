<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Servix Technical Requirements

**Scope:** Existing self-hosted Linux server management application. Not an OS specification.

## Technology baseline
| Layer | Current technology |
|---|---|
| Web | Next.js 16, React 19, Tailwind CSS 4 |
| API | NestJS 12, Express 5 |
| Host agent | Node.js / TypeScript |
| Worker | Node.js, BullMQ |
| Database | PostgreSQL 18, Prisma 7 |
| Cache/queues | Redis 8, ioredis, BullMQ |
| Mobile | React Native, Expo SDK 58 |
| Contracts | TypeScript, Zod |
| Tests | Vitest, Playwright |
| Monorepo | pnpm 12, Turborepo |

Versions are derived from manifests and may change. Check lockfile and workspace constraints before dependency changes.

## Repository map
| Path | Responsibility |
|---|---|
| apps/web | Next.js panel |
| apps/api | NestJS REST API and domain modules |
| apps/host-agent | Privileged local host agent |
| apps/worker | Background jobs |
| apps/mobile | Expo iOS/Android client |
| packages/types | Shared response/domain types |
| packages/validation | Shared Zod contracts |
| packages/permissions | RBAC definitions |
| packages/database | Prisma schema, migrations and client |
| packages/events | Domain events and job contracts |
| packages/auth | Authentication integration |
| packages/ai | Vendor CLI integrations |
| packages/skills | Skill library |
| packages/ui | Shared components and design tokens |
| infrastructure/native | Native production installer/services |
| infrastructure/docker | Development Compose environment |
| scripts | Release, test and maintenance tools |

## Production process model
| Process | Identity | Exposure |
|---|---|---|
| Web | servix-web | Network-facing panel |
| API | servix | Loopback/private local path |
| Worker | servix | No public listener |
| Host agent | root | Unix socket only |
| PostgreSQL | Servix-owned local instance | Local only |
| Redis | Servix-owned local instance | Local only |

Web must not receive database credentials or host-agent tokens. API is the policy enforcement point. Host agent must not authenticate end users or decide roles.

## Host compatibility
Repository describes 64-bit Intel/AMD Linux support with systemd or OpenRC paths, including Debian, Ubuntu, Fedora/RHEL family, openSUSE, Arch and Alpine. Detection also recognizes environments such as Unraid, Proxmox and TrueNAS. Feature availability depends on distribution/release, init system, package manager, kernel, hardware, drivers, Docker/libvirt and filesystem tools. Do not claim every feature works everywhere.

## API contract
- REST base: /api/v1. Authentication: /api/auth.
- OpenAPI generated from API code and shared contracts.
- JSON, camelCase, UUIDv7 where established, ISO-8601 UTC timestamps.
- Cursor pagination for growing collections.
- RFC 9457 application/problem+json errors.
- Zod validation for request inputs.
- Idempotency keys for supported writes.
- Origin checks, authentication, authorization and rate limits.
- Liveness and readiness health endpoints.
- Update generated OpenAPI and integration tests when routes/responses change.

## Database
- PostgreSQL is durable application storage; Prisma is the primary ORM/schema source.
- Migrations are versioned and reviewed for destructive effects and lock impact.
- Workspace context comes from authenticated membership, never client-supplied organization ID.
- Use tenant-scoped DB client for workspace-owned records.
- Unscoped access is limited to documented system contexts such as onboarding, auth, worker and monitor jobs.
- Seal secrets using the established mechanism.
- Add required foreign keys, uniqueness constraints and indexes.
- A backup is not proven until restore tests pass.

## Host agent
- No TCP listener; Unix socket restricted to API service identity.
- Authenticate requests with host-agent token.
- No database credentials or user passwords.
- Validate input and paths; use argument arrays, not user-controlled shell strings.
- Bound execution time and terminate process groups on timeout.
- Persist long-task state and output.
- Route host-changing API operations through HostActions.run for audit.
- Return explicit typed responses.

## Security
1. Enforce permissions on every protected API route.
2. Treat agent socket/token as privileged credentials.
3. Keep secrets out of web process and browser.
4. Hash API keys and enforce scope/expiry.
5. Rate-limit sign-in without trusting spoofable forwarding headers.
6. Require step-up for high-impact actions where policy requires it.
7. Validate paths, arguments, URLs and configuration.
8. Protect WebSockets with session, origin and short-lived ticket checks.
9. Disable AI CLI native shell/file-writing routes in AI Chat; route host actions through guarded tool.
10. Treat command classification as fallible; ambiguous commands require approval.
11. Verify signed releases before installation.
12. Redact passwords, tokens, private keys and secrets from logs.

Read SERVIX-AUDIT.md before security work. Verify findings against current source/tests because audit status may have changed.

## Reliability
- Separate liveness from readiness.
- Make jobs retry-safe where practical.
- Persist long-running task state and bound output.
- Back up database before risky updates/migrations.
- Test application and database recovery together.
- Keep structured logs with request/task IDs.
- Bound retention and rotate logs.
- Internet failure must not disable normal local management, subject to local license policy.

## Quality commands
Use repository scripts such as pnpm lint, pnpm typecheck, pnpm test, pnpm build, pnpm dev:up and pnpm --filter @servix/api test:integration. Run commands in the current branch and report actual results. Use disposable VMs/containers for host-specific and destructive tests.

## Engineering decision rules
- Extend existing domain modules; avoid unnecessary microservices.
- Follow docs/CONVENTIONS.md: one query or command per file.
- Reuse shared types and validation.
- Do not add another ORM, broker, workflow engine or realtime framework without an ADR.
- Docker Compose is for development; Docker is not required to run Servix in production.
- Preserve the current server-management product scope.
