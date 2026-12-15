<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Implementation Plan: SERVIX Automation (`/settings/automation`)

> **Author:** Raushan  
> **Branch:** `dev`  
> **Reference:** [Servix-Automation-Page-Mockup.png](../Servix-Automation-Page-Mockup.png) & SERVIX Automation System Design  
> **Status:** All 4 phases implemented & verified on `dev`

## Overview

Evolve Servix's existing Scheduled Jobs system (`apps/host-agent/src/settings/jobs`, `apps/api/src/modules/server/settings/jobs`, `apps/web/src/features/server/settings/jobs`) into **SERVIX Automation** at `/settings/automation` using a hybrid IDE layout (`My Scripts` master-detail workspace + `Execution History`, `Templates`, and `System Jobs` tabs), backed by a single host-owned execution manifest and immutable versioned script store under `/var/lib/servix/automations/`.

## Architecture Decisions

1. **Single authoritative host execution store** under `/var/lib/servix/automations/` (`manifest.json`, immutable `scripts/<id>/versions/`, per-run `runs/<id>/<runId>.json` + `.log`, `locks/`, `events/`, sealed root-only `secrets/`). PostgreSQL (`TENANT_DB`) stores drafts, secret metadata/RBAC, notification rules, audit logs, and event polling cursor.
2. **Offline-capable standalone runner**: Host cron invokes `/var/lib/servix/automations/run <automationId> cron` directly — scheduled scripts continue running if web, API, or host-agent restarts. Direct `argv` spawning, process-group isolation, lockfile overlap policies, byte-capped logs, secret env injection + redaction, and durable completion events.
3. **Safe defaults + legacy preservation**: New automations default to unprivileged `servix` user; legacy migrated Scheduled Jobs preserve `/bin/sh` + `root` with zero duplicate cron lines and a compatibility adapter for `/api/v1/server/jobs*`.
4. **Granular RBAC + Step-Up**: `automation:read`, `automation:read_logs`, `automation:edit`, `automation:run`, `automation:publish`, `automation:privileged`, `automation:secrets`. Privileged scripts and secrets default to `owner` (with optional org policy toggle for `admin`) and require `@RequireStepUp()`.
5. **Hybrid UI**: Mockup's master-detail IDE layout for `My Scripts` + top-level tabs for `Execution History`, `Templates`, and `System Jobs`, built with Servix's `@servix/ui` design tokens, `rem` units, CodeMirror 6 + `@codemirror/legacy-modes` (shell), `ServerQueries` + `<HydrationBoundary>`, and `t()` + `./lang-sync.sh`.

## Task Index

See [tasks/todo.md](./todo.md) for the live checklist, acceptance criteria, and phase checkpoints.

- **Phase 1 (Tasks 1–7):** Contracts, DB models, host-agent store/runner/migration/routes, NestJS API module, OpenAPI, tests.
- **Phase 2 (Tasks 8–14):** `/settings/automation` hybrid IDE UI, CodeMirror 6 shell editor, schedule/execution forms, live logs, version diff, System Jobs, import/export, i18n.
- **Phase 3 (Tasks 15–19):** Secrets Vault, durable notification outbox bridge, audited Template Gallery, host-aware pickers, one-time/boot triggers, native install & backup/restore.
- **Phase 4 (Tasks 20–21):** Security/fault-injection/migration E2E suite and final release quality gates on `dev`.
