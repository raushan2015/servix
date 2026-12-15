<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# SERVIX by TECHSHAN — server management

- Since 2026-10-12 this is a server management tool only. The AI office (agents, AI CEO, goals, tasks, projects, AI providers, integrations) was removed on the owner's word; the last commit with it is the tag `ai-office-final`. What is AI here: AI Chat (an assistant that runs commands on the server through one guarded tool, `run_command`; also from Telegram), AI Agents (install / update / sign in the vendors' CLIs on the server itself) and Skills (installed on the server for every agent). Do not bring office features back.

- There are no mockups any more (deleted 2026-10-07 on the owner's word). The product as it runs today is the reference: never add or bring back a feature, button or field because an older document, code comment or image shows it — if it is not in the product, it was left out or removed on purpose. Ask before adding anything nobody asked for. New screens follow the look of the existing ones (check with `scripts/screenshot.mjs`).
- Every text a person reads is written `t('English text')` (`@/lib/i18n`); after changing text run `./lang-sync.sh` and commit the locale files — see Languages in `docs/CONVENTIONS.md`.
- Structure: `docs/CONVENTIONS.md` — one query/command per file (API), one component / one action hook per file (web).
- Architecture: `docs/SYSTEM-DESIGN.md`, `docs/BACKEND-ARCHITECTURE.md`; plan: `docs/ROADMAP.md`.
- Dev stack runs in Docker with live reload: `pnpm dev:up` (web :3210, api :3221). Never delete `apps/api/dist` or `apps/worker/dist` — the containers run from them.
- Work on `dev`, push every commit there. `main` is the release branch: it receives `dev` only when everything is well (every push to `main` is tagged and published as the newest release by the self-hosted runner).
- API integration tests: `TEST_DATABASE_URL=… pnpm --filter @servix/api test:integration`.
- **Web and Mobile parity (permanent — the owner's rule):** Every feature, UI update, command, agent, setting or fix requested must be implemented and verified in **both** the web app (`apps/web`) and the mobile app (`apps/mobile`) by default, unless the owner explicitly asks for only one.

## Authorship (permanent — the owner's rules; do not remove or weaken without the owner's permission)

1. **Author name.** Use RAUSHAN KUMAR CHAUDHARY as the author name in code, comments, file headers, documentation and project metadata where an author is named. Never add Claude or Anthropic as an author.
2. **Scan the whole repository** — source, comments, README files, configuration, metadata, generated documentation — for Claude, Anthropic and other AI-provider branding used as authorship.
3. **Replace unwanted references.** Author or contributor credits to Claude or Anthropic become RAUSHAN KUMAR CHAUDHARY. AI-generated signatures and self-promotional branding are removed. Legitimate technical references stay: the Claude Code agent, the Anthropic provider, dependencies, vendored third-party files and required copyright notices.
4. **Git identity.** Commit as `Raushan` using the owner's configured email. Never add Claude or Anthropic as a co-author: no `Co-Authored-By: Claude`, `Claude-Session:` or "Generated with Claude Code" lines in commits, PRs or release notes. Do not rewrite published Git history without the owner's permission.
5. **Every task and session** follows these rules.
