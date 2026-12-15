<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# SERVIX Automation — Implementation Checklist

## Phase 1: Contracts, Permissions & Reliable Host Execution Foundation

- [x] **Task 1:** Shared types (`packages/types/src/automations.ts`), Zod schemas (`packages/validation/src/automations.ts`), granular permissions (`packages/permissions/src/index.ts`), and domain events (`packages/events/src/index.ts`)
- [x] **Task 2:** Prisma models (`AutomationDraft`, `AutomationSecret`, `AutomationNotificationRule`, `AutomationEventCursor`), `TENANT_MODELS`, `AuditWriter` events, and `rbac.ts` read-only key guard
- [x] **Task 3:** Host-agent versioned automation store (`/var/lib/servix/automations/`), path/ID guards, capability detector, and non-executing preflight validator + unit tests
- [x] **Task 4:** Hardened host runner, supervisor, overlap locks, `stop(runId)` process-group kill, byte-capped chunked logs, completion outbox, and `restoreAutomations()` startup reconciliation + unit tests
- [x] **Task 5:** Crontab reconciler, read-only `System Jobs`, idempotent legacy `/var/lib/servix/cron` migration + rollback, and `/v1/jobs/*` compatibility adapter + unit tests
- [x] **Task 6:** Host-agent `/v1/automations/*` HTTP routes & idempotent run actions wired in `apps/host-agent/src/routes.ts`
- [x] **Task 7:** NestJS `ServerAutomationsModule` (1 query/command per file, `HostActions.run`, RBAC + `@RequireStepUp`, OpenAPI `docs:responses` & `docs:openapi`) + `apps/api/test/server-automations.e2e.ts`

### Checkpoint 1: Backend & Host Execution Foundation
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, and API integration tests pass
- [x] OpenAPI contracts (`apps/api/openapi/responses.json`, `openapi.json`) up to date
- [x] Reviewed with user before starting Phase 2

---

## Phase 2: Hybrid Automation Workspace UI (`/settings/automation`)

- [x] **Task 8:** Settings registry card, `/settings/automation` SSR route (`ServerQueries` + `HydrationBoundary`), `settings/layout.tsx` permission update, `page-config.ts`, `global-search.tsx`, `query-keys.ts`, and `/server/settings/scheduled-jobs` compatibility banner
- [x] **Task 9:** Web API hooks (`queries.ts`, 1-file-per-action `api/actions/use-*.ts`, `invalidate.ts`) and hybrid `automations-view.tsx` shell (Header, KPI Strip, 4 top-level tabs)
- [x] **Task 10:** `My Scripts` master-detail IDE layout (left script list pane + right workspace header with Draft/Publish separation)
- [x] **Task 11:** `Script` editor sub-tab (shared CodeMirror 6 + `@codemirror/legacy-modes` shell syntax, `Ctrl/Cmd+S`, preflight diagnostics, collapsible Quick Actions & Common Templates rail)
- [x] **Task 12:** `Schedule` (Visual Schedule Builder + next 5 runs + timezone/DST + missed/overlap policies) & `Execution` policy sub-tabs
- [x] **Task 13:** Bottom `Run History` + live cursor-polled `Logs` / `Run Details` split pane, global `Execution History` tab, and `History & Versions` diff/restore sub-tab
- [x] **Task 14:** `System Jobs` tab, `Import` / `Export` dialogs, responsive verification, and `./lang-sync.sh`

### Checkpoint 2: Core Automation Workspace End-to-End
- [x] Full browser workflow implemented without SSH
- [x] `pnpm lint`, `pnpm typecheck`, and `pnpm --filter @servix/web build` pass
- [x] Reviewed with user before starting Phase 3

---

## Phase 3: Secrets, Notifications, Templates, Host Selectors & Resilience

- [x] **Task 15:** Split-trust Automation Secrets Vault (DB metadata + root-only host sealed keystore + runner env injection & log redaction + `Variables & Secrets` sub-tab)
- [x] **Task 16:** Durable host-to-API completion event poller + notification evaluator (Bell, Email/BullMQ, Telegram) + `Notifications` sub-tab
- [x] **Task 17:** Audited Template Gallery (`Templates` tab + server catalog + syntax-checked multi-distro safe templates)
- [x] **Task 18:** Shared `FolderPickerDialog` & host-aware selectors (Folders, Containers/Stacks, Linux Services, Storage Mounts)
- [x] **Task 19:** One-time & on-boot triggers + native installer (`setup.sh`) & backup/restore (`servix`, host-agent backup/restore) integration

### Checkpoint 3: Feature Complete & Resilient
- [x] All Phase 3 tests, lint, and typecheck pass

---

## Phase 4: Hardening, Fault Injection & Release Verification

- [x] **Task 20:** Security, RBAC, step-up, symlink/traversal, secret redaction, notification evaluator, crash/reboot recovery, one-time trigger, and migration/backup test suite
- [x] **Task 21:** Final quality gates (`pnpm lint`, `pnpm typecheck`, `pnpm --filter @servix/host-agent test`, API integration tests, `docs:responses`, `docs:openapi`, `./lang-sync.sh`, `pnpm --filter @servix/web build`, brand/authorship audit) on `dev`
