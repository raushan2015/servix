<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Backend Architecture

How the backend of Servix is built, and why. Companion to [SYSTEM-DESIGN.md](SYSTEM-DESIGN.md) (what the product
is, its parts, who may what).

Last rewritten: 2026-10-12, for the product as it runs (a server management tool; the AI office of earlier
versions was removed, tag `ai-office-final`).

---

## 1. Shape

Four processes, all TypeScript, sharing code through `packages/*`.

| Process | Role | Runs as |
|---|---|---|
| `apps/api` (NestJS) | All HTTP: REST under `/api/v1`, sign-in under `/api/auth`. Decides who may ask for what | `servix` |
| `apps/host-agent` (plain Node.js) | Reads and changes the server for the API | `root` |
| `apps/worker` (BullMQ) | Email; the daily clean-up of old records | `servix` |
| `apps/web` (Next.js) | The pages; passes `/api/*` on to the API | `servix-web` |

```
Browser ──▶ web ──/api/*──▶ api ──▶ PostgreSQL
                             │  └─▶ Redis ──▶ worker
                             └─▶ host agent ──▶ the server (as root)
```

**One API, not many services:** one install serves one server and a handful of people; strong boundaries come from
NestJS modules, not from the network. The one boundary that is a process boundary is the one that matters: the API
has no root and the host agent has no idea of people.

There is no realtime service, no object storage and no workflow engine. Pages poll; files are the server's own
files; long work runs on the server as a detached task of the host agent.

## 2. API layout

```
apps/api/src/
├── main.ts                 helmet, Better Auth mounted at /api/auth, JSON body (3 MB), prefix /api/v1, OpenAPI docs (core/http/api-docs.ts)
├── app.module.ts           every module, the error filter, the idempotency interceptor
├── config/                 the environment, checked with Zod at start (a wrong one stops the start)
├── cli/                    programs the `servix` command runs (reset-password)
├── core/                   what every module uses; no page's logic
│   ├── context/            RequestContext in AsyncLocalStorage (request id, user, workspace, role)
│   ├── database/           PrismaService (unscoped) and TENANT_DB (scoped to the workspace)
│   ├── auth/               Better Auth, AuthGuard (session cookie, app token or API key), step-up, socket tickets
│   ├── rbac/               PermissionGuard, @RequirePermission, the parts of the server a person may open
│   ├── http/               OriginGuard, RateLimitGuard, ZodValidationPipe, pagination, idempotency
│   ├── errors/             problem+json for every error
│   ├── events/             the typed DomainEventBus
│   ├── host-agent/         the client of the host agent's socket; HostActions (act, then record)
│   ├── server-settings/    settings of the install itself (email server, panel address)
│   ├── redis/ queue/       ioredis; BullMQ producers
│   ├── metrics/ health/    request counters; /health/live and /health/ready
│   └── secrets/            sealing of stored secrets
└── modules/                one folder per domain
    ├── server/             the Dashboard, and one folder per Settings page of the server
    ├── server-docker/  server-vms/  server-files/  server-storage/  server-smb/
    ├── chats/              AI Chat (and its Telegram channel)
    ├── ai-agents/  skills/
    ├── systems/            Servix's own services: monitor, alerts, events
    ├── settings/  me/  api-keys/  onboarding/  notifications/  feedback/  updates/
    └── activity/  audit/   the writers of the feed and of the audit log
```

Inside a module (see [CONVENTIONS.md](CONVENTIONS.md)): `<domain>.controller.ts` is HTTP only;
`queries/<name>.query.ts` holds one read, `commands/<name>.command.ts` one write; `shared/` mappers and helpers;
`handlers/` listen to domain events. There is no repository layer over Prisma.

Request and response shapes are Zod schemas in `packages/validation` and types in `packages/types`, used by the API
and the web app alike.

## 3. A request

```
helmet → request id, log
  → /api/auth/*       Better Auth (sign-up is closed: 404)
  → JSON body
  → OriginGuard       a request that changes something comes from the panel's own pages (or a phone app)
  → AuthGuard         session cookie, app token or API key → the person; their membership → workspace and role
  → PermissionGuard   @RequirePermission, and the part of the server the path belongs to
  → StepUpGuard       where a route asks for the password again
  → RateLimitGuard    per person, in Redis
  → ZodValidationPipe → controller → query/command → DomainEventBus
  → ProblemDetails    every error leaves as problem+json
```

## 4. Workspaces

A server has one workspace that owns it (`Organization.hostOwner`): the one the first account made. The data model
keeps `organizationId` on the tables of a workspace, and `TENANT_DB` — a Prisma client extension — adds it to every
read and write of those models (`Member`, `Activity`, `Service`, `Alert`, `Setting`, `AuditLog`, `SystemEvent`,
`Chat`), so a query cannot forget it. The workspace comes from the signed-in person's membership, never from the
request. Code that runs without a person (onboarding, sign-in, the worker, the monitors) uses the unscoped
`PrismaService` on purpose.

## 5. Who may what

| Who | How |
|---|---|
| A person | Better Auth session in an httpOnly cookie (first-party: the browser only ever talks to the web panel). Two-factor and passkeys optional |
| A phone app | The same Better Auth session, as `Authorization: Bearer <token>`: sign-in answers an app with the signed token in the header `set-auth-token` (a browser never gets it, `sessionTokenForApps`). The app sends no Origin, or `servix://app` (`APP_ORIGIN`) where Better Auth wants one: the two-factor step, which keeps a cookie. Its WebSockets (terminal, container shell, VM console) open with `?ticket=` from `POST /me/socket-ticket`: once, within 30 seconds, for that session (`core/auth/socket-auth.ts`). `GET /panel` says, without signing in, that an address is a Servix panel and which version |
| A script | `Authorization: Bearer tsk_…`; stored as a SHA-256 hash; belongs to a person and acts with their rights |
| The API to the host agent | The agent's token, over a Unix socket only the API's user can open |

Roles and permissions are in `packages/permissions`: `owner`, `admin`, `operator`, `viewer`; permissions
`server:read | operate | manage`, `systems:read | operate`, `settings:manage`, `members:manage`, `org:manage`.
Operators and viewers also carry the list of parts they may open (`Member.areas`: docker, vms, files, storage, smb,
settings); the path of a request says which part it belongs to (`areaOfPath`). AI and the terminal are for
administrators only. The web app hides what a person may not do from the same map (`/me`).

Nobody registers themselves: the first account is made by `POST /onboarding/register` on an install without one;
everyone else is added by an administrator.

## 6. API conventions

| Topic | Convention |
|---|---|
| Base | `/api/v1`, JSON, camelCase, UUIDv7 ids, ISO-8601 UTC times |
| Actions | A verb in the path when it is not plain create/read/update/delete (stop a container, run a health check) |
| Lists | `?limit=` and `?cursor=` → `{ data, nextCursor }` where a list can grow |
| Errors | RFC 9457 `application/problem+json`: `{ type, title, status, detail, code, errors?, requestId }` |
| Validation | 400 with the field errors of Zod |
| Idempotency | `Idempotency-Key` on a POST: the answer is kept in Redis for a day and given again — except an answer that held a secret shown once |
| Docs | OpenAPI at `/api/docs` (JSON at `/api/docs-json`) for a signed-in person or an API key; signed out, the page goes to sign-in and the rest answers 401. Built from the code (`core/http/openapi-document.ts`): bodies, queries and path parameters from the Zod schemas given to `zod(...)`, summaries from `@ApiOperation`, sections from `@ApiTags`, responses from the handlers' TypeScript return types — the host agent's route types where a handler passes its answer on — generated into `apps/api/openapi/responses.json` by `scripts/openapi-responses.mjs` (shared types as components), what a route needs (permission, full-access key, step-up) and the errors it can answer from its guards' metadata. The whole document is also kept as `apps/api/openapi/openapi.json` (`pnpm --filter @servix/api docs:openapi`; `api-docs.e2e.ts` fails when it is out of date): the phone apps generate their client from it |

## 7. The host agent

`apps/host-agent` is one Node.js program with no framework. It listens on `/run/servix/host-agent.sock`, refuses
every request without `HOST_AGENT_TOKEN`, and knows nothing of people: the API decides, the agent does.

- It reads the server directly (`/proc`, `/sys`, the tools of the distribution) and changes it by running those
  tools — entered into the server's own namespaces through PID 1, with an argument list, never through a shell
  where a name or a path comes from a person (`host-cmd.ts`). Shell scripts are its own (`runtime/target.ts`).
- A command has a time limit. When it is up, the command is stopped **together with everything it started**
  (`spawn-group.ts`: a process group of its own, TERM, then KILL).
- Long work — an upgrade, an install, a backup, an update of Servix itself — runs as a detached task on the
  server with its output in a file, and survives a restart of the agent (`settings/tasks.ts`).
- One folder per page: `docker/`, `vm/`, `files/`, `storage/`, `smb/`, `settings/<page>/`; `collectors/` and
  `sampler.ts` gather the Dashboard's figures and keep their history; `runtime/` is AI (§8).
- It makes no assumption of systemd or apt: OpenRC, apk, dnf, pacman and zypper paths are tried against throwaway
  containers (`scripts/agent-in-container.sh`).

**Every change goes through `HostActions.run`** in the API (`core/host-agent/host-actions.ts`): the call to the
agent, then a `server.action` event — or `server.action_failed` with who asked and why it failed. That event
becomes the audit record and the line in Recent Activity.

## 8. AI

- **AI Agents** (`modules/ai-agents`, agent `runtime/`): the vendors' CLIs, described one per file in
  `packages/ai/src/cli-tools` — how each is installed, updated, signed in, and run for one answer.
- **AI Chat** (`modules/chats`): an answer is one run of a CLI on the server, as root, in a folder of its own
  (`~/.servix/chat`). The agent keeps the run's output lines; the API reads them as they come.
  - The CLI's own shell and file writing are switched off for the run: a flag (Claude Code, Codex, Copilot CLI,
    Pi), a settings file of the run (Gemini CLI), or a hook that refuses every tool that is not reading or
    Servix's own (Antigravity CLI — `packages/ai/src/antigravity-chat.ts`; without the hook the run is not
    started).
  - It gets one tool from Servix, `run_command`, as an MCP server named `servix` — a small shell program that
    only carries messages between the CLI and the agent through files of the run. The agent holds each call until
    the API has answered it.
  - The API judges the command (`shared/command-risk.ts`: does it only look, or change something?) against the
    owner's policy (`ask_changes`, the default, or `never_ask`, "Sandbox Mode"), asks the person where needed,
    runs it through the agent, shows it as a step of the answer and writes `chat.command_ran` or
    `chat.command_denied` to the audit log. Two approvals of the same step at the same moment run it once.
  - Telegram (`handlers/telegram-inbox.ts`): the same chat from a private chat with the person's own bot.
- **Skills** (`modules/skills`, `packages/skills`): the library and what is installed on the server.

## 9. Events, activity, audit

A command announces what it did as a typed event (`packages/events`) after the write succeeded:

```ts
bus.emit('server.action', { orgId, actor, action, target, detail })
```

| Handler | Writes |
|---|---|
| Activity writer (`modules/activity/handlers`) | The feed a person reads ("Stopped container nginx") |
| Audit writer (`modules/audit/handlers`) | The audit log: sign-ins, people and roles, API keys, two-factor and passkeys, every change on the server, every command of AI Chat, a change that failed |
| Notifications | The bell, and email where the person asked for it |

Events are delivered inside the API process. A crash between a write and its handler loses that record — known and
accepted for now (see ROADMAP).

## 10. Background work

| What | Where |
|---|---|
| Email (`email.send`) | `apps/worker`, queue `email`; the mail server is configured under Settings › Email & Notifications, else logged |
| Old records (`records.prune`) | `apps/worker`, once a day and a minute after its start; limits in `packages/database/src/retention.ts` |
| Servix's own services | `modules/systems/monitor` in the API: heartbeats, alerts, events |
| Work on the server | The host agent's tasks and its own schedulers (backup jobs, snapshots) |

## 11. Updates

`modules/updates` asks GitHub Releases for the newest version and, when the owner says so, has the host agent start
`servix update` as a task; the page follows the installer's output. What the installer does — signature, copy of
the database, the way back when the new version does not start — is in `install.sh` and
`infrastructure/native/setup.sh` and described in SYSTEM-DESIGN §7.

## 12. Security checklist

- The web panel is the only listener on the network; the API listens on 127.0.0.1, the agent on a socket.
- The web panel's user reads no secret and cannot open the agent's socket. The program folder belongs to root.
- A request that changes something comes from the panel's own pages (OriginGuard) or a phone app (no Origin,
  or `servix://app`, which no page can send); pages are not shown in another site's frame. A WebSocket opens with
  the cookie from the panel's own address, or a one-time ticket.
- No self-registration. Rate limits on sign-in and on the API. Password again for dangerous actions and for
  making an API key.
- Input validated by Zod; output mapped to explicit shapes; secrets never returned after the moment they are made.
- The agent takes argument lists, keeps to allowed roots for files, and refuses system disks.
- AI Chat: the CLIs' own tools are off; every command is judged, shown and recorded.
- Releases are signed; an update never goes back to an older version.
- Accepted by the owner (2026-10-12): HTTP is the default until the owner turns HTTPS on (`servix https`);
  AI Chat and the terminal do not ask for the password again.

## 13. Observability

- Logs: JSON lines with the request id (pino in the API and worker). systemd's journal keeps them; on OpenRC they
  are files in `/var/log/servix`, rotated weekly or at 10 MB. `servix logs [service]` shows them.
- Health: `/api/v1/health/live` and `/api/v1/health/ready`; the installer and the updater wait for them.
- The Systems page shows the same signals to the owner.

## 14. Testing

| Level | Tool | What |
|---|---|---|
| Unit | Vitest | `packages/ai` (CLI definitions, parsers, the Antigravity hook), `packages/skills`, `apps/host-agent` (parsers, plans, the process group) |
| Integration | Vitest, the compiled API over HTTP, a throwaway PostgreSQL database | Every endpoint: the good path, validation, roles and parts, isolation between workspaces. `apps/api/test/*.e2e.ts` |
| The server itself | Throwaway containers | The host agent's write paths on each distribution (`scripts/agent-in-container.sh`) |
| Pages | `scripts/screenshot.mjs`, Playwright | A new screen beside the existing ones |

`TEST_DATABASE_URL=… pnpm --filter @servix/api test:integration` — the role must be allowed to create a database;
Redis is `TEST_REDIS_URL`. CI runs lint, type checks, unit and integration tests and the build on every push to
`dev` and `main`.

## 15. Configuration

Each process checks its environment at start and refuses to run with a wrong one. In development everything reads
`.env` (see `.env.example`) and runs in Docker with live reload (`pnpm dev:up`: web :3210, API :3221). On a server
the installer writes `/etc/servix/*.env`.
