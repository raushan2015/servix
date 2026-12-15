<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Contributing to SERVIX

Thank you for your interest in contributing to **SERVIX by TECHSHAN**! Community contributions—whether bug reports, feature ideas, documentation improvements, translations, or pull requests—help make SERVIX better for everyone.

---

## Ways to Contribute

- **Report bugs:** Share reproducible issues on [GitHub Issues](https://github.com/raushan2015/servix/issues) with your Linux distribution, version, and logs.
- **Suggest improvements:** Open an issue to discuss new server management tools, UX improvements, or mobile enhancements before writing large changes.
- **Submit code:** Fix bugs, improve existing modules, or add features across the Web panel, Mobile app, NestJS API, Host Agent, Worker, or Linux installer.
- **Improve documentation & translations:** Clarify setup/usage docs, add examples, or help improve translations in `apps/web/src/locales/`.
- **Test across Linux distros:** Verify `install.sh`, `servix` CLI, Docker, KVM, Samba, and host tools on supported 64-bit x86_64 distributions.

> **Security vulnerabilities:** Please **do not** open a public issue for security bugs. Report them privately to [support@techshan.app](mailto:support@techshan.app) with reproduction details so we can investigate and patch them responsibly.

---

## Before You Start

1. **Check existing issues & roadmap:** Look through [GitHub Issues](https://github.com/raushan2015/servix/issues) and [docs/ROADMAP.md](docs/ROADMAP.md) to see if someone is already working on the idea.
2. **Understand the architecture:** Read [docs/SYSTEM-DESIGN.md](docs/SYSTEM-DESIGN.md), [docs/BACKEND-ARCHITECTURE.md](docs/BACKEND-ARCHITECTURE.md), and [docs/MOBILE-SYSTEM-DESIGN.md](docs/MOBILE-SYSTEM-DESIGN.md).
3. **Web & Mobile parity:** SERVIX supports both a web panel (`apps/web`) and an Expo React Native mobile app (`apps/mobile`). User-facing features, settings, and bug fixes should target **both** Web and Mobile whenever applicable (or explain in your PR if a change is intentionally platform-specific).
4. **Target the `dev` branch:** Active development happens on `dev`. The `main` branch is reserved for releases (pushes to `main` trigger the release workflow).

---

## Local Development Setup

### Prerequisites

- **Node.js** `>= 24` (see [`.nvmrc`](.nvmrc))
- **pnpm** `12.6.0` (recommended via `corepack enable`)
- **Docker & Docker Compose** (for the local PostgreSQL, Redis, and live-reload dev stack)

### 1. Fork, Clone, and Branch from `dev`

```bash
git clone https://github.com/<your-username>/servix.git
cd servix
git checkout dev
git checkout -b feat/your-change
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in local development secrets (never commit `.env`):

```bash
cp .env.example .env
```

At minimum, generate values for `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `HOST_AGENT_TOKEN` (`openssl rand -hex 32`), and set `ADMIN_PASSWORD` for `pnpm db:seed`.

### 3. Install Dependencies & Start the Dev Stack

```bash
# Install workspace dependencies
pnpm install

# Start local dev containers with live reload (Web :3210, API :3221)
pnpm dev:up
pnpm dev:logs          # follow container logs
```

> **Note:** Do not delete `apps/api/dist` or `apps/worker/dist` while the dev containers are running, as the containers execute from those build directories.

### 4. Database Setup

```bash
pnpm db:generate       # generate Prisma client
pnpm db:migrate        # apply database migrations
pnpm db:seed           # seed initial demo data
```

### 5. Mobile App Development (Optional)

```bash
pnpm --filter @servix/mobile start     # Start Expo Metro dev server
pnpm --filter @servix/mobile test      # Run mobile Jest tests
```

---

## Project Structure

```text
servix/
├── apps/
│   ├── web/            # Next.js 16 + React 19 + Tailwind CSS 4 web panel
│   ├── api/            # NestJS 12 REST API (/api/v1), Better Auth & OpenAPI
│   ├── host-agent/     # Privileged host daemon over a local Unix socket
│   ├── worker/         # BullMQ background jobs
│   └── mobile/         # Expo SDK 58 / React Native mobile app (iOS, Android, Web)
├── packages/
│   ├── ai/             # AI CLI agent definitions & chat runtime helpers
│   ├── api-client/     # OpenAPI-generated TypeScript API client (shared with mobile)
│   ├── auth/           # Shared Better Auth configuration & helpers
│   ├── config/         # Shared TypeScript & lint configs
│   ├── database/       # Prisma schema, migrations, and client
│   ├── events/         # Typed domain event definitions
│   ├── permissions/    # RBAC role & per-area permission matrices
│   ├── skills/         # Bundled & installable AI agent skills catalog
│   ├── types/          # Shared DTOs and interfaces
│   ├── ui/             # Shared web UI components
│   └── validation/     # Shared Zod request/form schemas
└── infrastructure/
    ├── docker/         # Local development Docker Compose stack
    └── native/         # Production Linux installer & servix CLI
```

---

## Coding Conventions

Please follow [docs/CONVENTIONS.md](docs/CONVENTIONS.md) so the codebase stays modular and consistent:

- **API (`apps/api`):**
  - Keep one query (`queries/<name>.query.ts`) or one command (`commands/<name>.command.ts`) per file.
  - Keep controllers thin (routing, `@ApiOperation`, `@ApiTags`, `@RequirePermission`, `zod(...)` validation).
  - Use the tenant-scoped Prisma client (`TENANT_DB`) for organization data and `HostActions.run` for host-level operations so audit logs are recorded.
  - Add integration tests in `apps/api/test/` for new or changed endpoints.
- **OpenAPI & Mobile Client Sync:**
  - If you change API routes, request schemas, or response types, regenerate both OpenAPI artifacts and commit them:
    ```bash
    pnpm --filter @servix/api docs:responses
    pnpm --filter @servix/api-client generate
    ```
- **Web (`apps/web`):**
  - One component per file and one mutation hook (`api/actions/use-<action>.ts`) per file.
  - Use centralized query keys from `lib/query-keys.ts` and prefetch server queries with `<HydrationBoundary>` to avoid empty-then-pop-in states.
- **Internationalization (i18n):**
  - Wrap all user-facing strings in `t('English text')` or `tk('English text')` from `@/lib/i18n` (the English string is the key).
  - If you have `GOOGLE_TRANSLATE_API_KEY` set in `.env`, run `./lang-sync.sh` and commit the updated `apps/web/src/locales/*.json` files. If you do not have a key, mention in your PR that locale sync is needed rather than hand-editing generated locale keys.
- **Formatting & Linting:**
  - Code is formatted with Prettier (`.prettierrc.json`) and linted with `oxlint` (`.oxlintrc.json`).

---

## Verification Checklist Before Opening a PR

Run these checks locally before pushing (they mirror [`.github/workflows/ci.yml`](.github/workflows/ci.yml)):

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build

# Unit tests
pnpm --filter @servix/ai --filter @servix/skills --filter @servix/host-agent --filter @servix/mobile test

# Verify OpenAPI client types are in sync
pnpm --filter @servix/api-client generate && git diff --exit-code packages/api-client/src/schema.d.ts
```

If you have PostgreSQL and Redis available for API integration tests:

```bash
TEST_DATABASE_URL="postgresql://..." TEST_REDIS_URL="redis://..." pnpm --filter @servix/api test:integration
```

> **Note on CI:** For security reasons, the repository's self-hosted CI workflow runs on pushes to `dev` and `main` rather than directly on external fork pull requests. Including your local check results in your PR description helps maintainers review and merge faster.

---

## Pull Request Guidelines

1. **Open PRs against `dev`**, not `main`.
2. **Keep PRs focused:** Smaller, single-purpose PRs are much easier to review than large multi-feature changes.
3. **Describe what & why:** Explain the problem solved, how to test it, and note any database migrations, `.env.example` updates, or pending `./lang-sync.sh` runs.
4. **Include screenshots or recordings** for UI changes on Web and Mobile (`scripts/screenshot.mjs` can help capture Web screenshots).
5. **Use clear commit messages** (e.g., `feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`).

---

## License

By contributing to SERVIX, you agree that your contributions will be licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-only)** — see [LICENSE](LICENSE).
