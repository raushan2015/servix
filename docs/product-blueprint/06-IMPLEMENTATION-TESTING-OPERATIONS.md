<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Servix Implementation, Testing and Operations

## 1. Purpose
This is the delivery and verification framework for the existing Servix server-management product. It does not authorize new product scope. Current product behaviour, repository conventions, owner instructions and audit evidence remain authoritative.

## 2. Before changing code
1. Read root CLAUDE.md and relevant docs.
2. Read docs/SYSTEM-DESIGN.md and docs/BACKEND-ARCHITECTURE.md.
3. Read docs/CONVENTIONS.md and module-specific README.
4. Read SERVIX-AUDIT.md for security-sensitive work.
5. Inspect Git branch/status and preserve user changes.
6. Inspect target route, API module, host-agent implementation, tests and OpenAPI.
7. Confirm scope and avoid unrelated refactors.
8. Do not use retired AI-office documents or mockups as requirements.

## 3. Implementation conventions

### API
Use one controller per domain module, HTTP-only controllers, one query/command per file, tenant-scoped DB client for workspace data, shared Zod/types, HostActions.run for host changes, domain events after successful writes, integration tests and current OpenAPI artifacts.

### Web
Keep route files thin. Use feature views, one component per file, query hooks for reads, one mutation hook per action, shared query keys, existing hydration pattern, design tokens and localized strings.

### Host agent
Keep API narrow and typed. Validate inputs, use bounded argument arrays, enforce file roots, protect critical devices/processes, persist long tasks and test distro/init paths in isolation. Never make end-user authorization decisions in the agent.

### Mobile
Reuse API contracts, validation and permissions. Do not invent mobile-only business rules. Preserve auth/socket-ticket behaviour. Keep mobile work separate unless requested.

## 4. Delivery phases
| Phase | Focus | Outputs |
|---|---|---|
| 0 | Scope/evidence | Requirement, modules, risk, acceptance criteria |
| 1 | Backend contract | Types, validation, route, permission, migration |
| 2 | Host operation | Agent route, bounded execution, audit |
| 3 | Web UI | Hooks, view, states, localization |
| 4 | Mobile impact | Compatibility review and required native work |
| 5 | Verification | Unit, integration, host and UI tests |
| 6 | Release readiness | OpenAPI, migration review, docs and rollback plan |

Do only phases relevant to the request. A host feature is not complete if only its UI exists.

## 5. Testing strategy

### Unit
Test parsing, validation, permissions, command-risk policy, argument construction, path canonicalization, process timeout/termination, distro detection, data mapping and error conversion.

### API integration
Test success, invalid input, unauthenticated/unauthorized requests, roles/areas, tenant isolation, step-up, idempotency, audit success/failure/denial and OpenAPI correctness.

### Host environments
Use disposable VMs/containers for Debian/Ubuntu, Fedora/RHEL/SELinux, openSUSE, Arch and Alpine/OpenRC paths. Test Docker/libvirt present/absent, missing utilities, service restart and timeouts. Never run destructive disk, RAID, encryption, bootloader or network tests on production data.

### Web and mobile
Test hydration, loading/error/empty/unsupported states, direct API denial, destructive confirmation, responsive layouts, terminal/VM console tickets, auth/2FA/session expiry, localization and mobile connection workflows.

### Release
Build from committed source, verify signature/checksum, install clean host, upgrade previous version, test migration/rollback, reboot, backup/restore and uninstall retention/purge in disposable environments.

## 6. Security checklist
- [ ] Protected routes have explicit permission metadata.
- [ ] Server-area permissions enforced server-side.
- [ ] Tenant context derived from authenticated user.
- [ ] Host agent has no public listener.
- [ ] Socket/token permissions are restrictive.
- [ ] Web process has no host/database secrets.
- [ ] Host arguments validated and bounded.
- [ ] File paths cannot escape allowed roots.
- [ ] High-impact operations use intended approval/step-up.
- [ ] AI tools cannot bypass guarded command path.
- [ ] API keys enforce scope and expiry.
- [ ] Auth rate limits resist spoofed headers.
- [ ] Logs redact credentials and sensitive payloads.
- [ ] Release signature verified.
- [ ] Backup and rollback tested.

Check SERVIX-AUDIT.md and verify every finding against current source and tests. Historical checkboxes are not proof of current status.

## 7. Observability
Use structured JSON logs, request/task IDs, liveness/readiness endpoints, service health, agent task output/exit status and audit events. Do not log secrets, report a task successful merely because it spawned, treat stale metrics as current or swallow partial failures.

## 8. Production paths
| Path | Purpose |
|---|---|
| /opt/servix/app | Application and release files |
| /opt/servix/node | Private Node.js runtime and package tooling |
| /opt/servix/stacks | Compose stacks deployed by Servix |
| /etc/servix | Configuration and secrets |
| /var/lib/servix | Persistent state and backups |
| /var/log/servix | Logs on applicable OpenRC systems |
| /run/servix | Runtime socket and transient files |

Keep program folder root-owned and non-writable by service users. Isolate web service from secrets. Do not overwrite host configuration outside the installer/agent ownership model.

## 9. Backup and update policy
Back up database before risky updates. Verify backup integrity and restore on disposable instance. Preserve previous application version until health checks pass. Review migration reversibility. Report update failure and final recovery state. Do not assume database rollback is safe after irreversible migration.

## 10. Release checklist
- [ ] Requested scope only; no unrelated features.
- [ ] Existing user changes preserved.
- [ ] Migrations reviewed for data loss/locks.
- [ ] Shared types and validation updated.
- [ ] OpenAPI artifacts regenerated and checked.
- [ ] Unit and integration tests run.
- [ ] Host tests run where relevant.
- [ ] Web/mobile checks run where relevant.
- [ ] Lint, typecheck and build run.
- [ ] Locale files synchronized.
- [ ] Documentation updated.
- [ ] Release integrity and rollback checked.
- [ ] No secrets or local env files included.
- [ ] Git diff reviewed.
- [ ] No commit/push unless explicitly requested.

## 11. Known risk sources
Roadmap/audit mention API-key scope/expiry, Telegram approval semantics, audit durability, AI command handling, database constraints/indexes, Redis failure behaviour, release pipeline isolation, service confinement/readiness, responsive layouts and host-specific verification. These are dated risk sources; inspect current branch, reproduce safely and add regression tests before treating them as open.

## 12. Definition of done
A feature is complete only when it meets requested behaviour, enforces permissions and validation, audits side effects, handles errors/partial failure, passes relevant tests, is verified on supported host environments where applicable, has usable responsive UI, has accurate documentation and preserves unrelated user work.
