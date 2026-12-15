# Servix Compute — Phase 3 Implementation Plan & Checklist

Author: RAUSHAN KUMAR CHAUDHARY<br>
License: AGPL-3.0-only  
Branch: `dev`

---

## 1. Milestone Implementation Checklist

- [x] **Milestone 1 — Research and architectural audit**
  - [x] Inspect completed Phase 2 (`apps/api/src/modules/connect`, `apps/host-agent`, `apps/web`, `apps/mobile`, `packages/*`)
  - [x] Research HTCondor, Nomad, Linux kernel cgroups v2 & PSI, systemd, Docker/containerd, libvirt, Ray, Incus (`docs/SERVIX-COMPUTE-RESEARCH.md`)
  - [x] Define resource models, policies, enforcement, reservations, protection (`docs/SERVIX-COMPUTE.md`)
  - [x] Document threat model (`docs/SERVIX-COMPUTE-SECURITY.md`)
- [x] **Milestone 2 — Resource inventory**
  - [x] Shared Compute types (`@servix/types`), Zod validation (`@servix/validation`), permissions (`@servix/permissions`), events (`@servix/events`)
  - [x] Host-agent normalized CPU, memory, deduplicated storage, GPU, network, and OS capability detection (`apps/host-agent/src/compute/`)
  - [x] Local resource inventory API (`apps/api/src/modules/compute/inventory/`)
- [x] **Milestone 3 — Contribution policies**
  - [x] Prisma schema models + numbered migration (`ComputeNodeInventory`, `ComputeContributionPolicy`, `ComputePeerGrant`, `ComputeCapacitySnapshot`, `ComputeReservation`, `ComputeAllocation`, `ComputeProtectionEvent`, `ComputeDiagnosticRun`)
  - [x] Policy CRUD, explicit opt-in, modes (`disabled`, `fixed`, `dynamic`, `scheduled`), headroom, peer grants, revision control, step-up & audit logging
- [x] **Milestone 4 — Capacity calculation and resource pool**
  - [x] Deterministic capacity calculator + structured eligibility reason codes + unit tests
  - [x] Authenticated resource advertisements (`PeerAuthGuard` + AES-256-GCM + freshness/sequence checks)
  - [x] Aggregate resource pool & node availability queries
- [x] **Milestone 5 — Reservations and allocation accounting**
  - [x] Destination-owned atomic PostgreSQL reservation transactions + idempotency
  - [x] Lease renewal, release, expiration, reconciling state, simultaneous request concurrency tests
- [x] **Milestone 6 — Linux resource enforcement**
  - [x] Dedicated managed cgroup hierarchy (`servix-compute.slice` + cgroupfs fallback)
  - [x] CPU (`cpu.max`, `cpu.weight`, `cpuset.cpus`), Memory (`memory.high`, `memory.max`, `memory.swap.max`, `memory.oom.group`), Disk I/O (`io.max`, `io.weight`), PIDs (`pids.max`)
  - [x] Read-back limit verification & graceful fail-closed handling for unsupported controllers
- [x] **Milestone 7 — Workload isolation and diagnostics**
  - [x] Restricted diagnostic executor (strictly predefined bounded templates only; no arbitrary commands/scripts)
  - [x] Unprivileged execution identity, isolated temp workspace, hardened Docker isolation option
  - [x] Cancellation, timeout enforcement, and verified resource cleanup
- [x] **Milestone 8 — Production protection**
  - [x] Autonomous local protection engine in `apps/host-agent` (operates without API/network connectivity)
  - [x] PSI + CPU/memory/IO/service monitoring, hysteresis, dynamic CPU/IO throttling, memory reclamation
  - [x] Emergency stop & explicit resume, startup crash recovery & orphan reconciliation
- [x] **Milestone 9 — Web and mobile GUI**
  - [x] Web Compute section (`Overview`, `Nodes`, `Resource Policies`, `Protection`, `Allocations`, `Diagnostics`, `Activity`), sidebar integration, server selector & SSR prefetch
  - [x] Mobile Compute screens, server-scoped queries, OpenAPI client regeneration, 11-locale `./lang-sync.sh`
- [x] **Milestone 10 — Security, testing and optimization**
  - [x] Threat-model & security regression tests
  - [x] Real OS-level cgroup v2 enforcement tests & protection scenario tests
  - [x] Two-installation integration tests (`apps/api/test/compute.e2e.ts`)
  - [x] Measured overhead benchmarks (capability detection, inventory collection, protection evaluation, diagnostic execution & cleanup latency, memory RSS delta)
  - [x] Full regression suite (`lint`, `typecheck`, `host-agent`, `api unit + e2e`, `mobile`, `build`)

---

## 2. Compatibility & Enforcement Matrix

| Environment | Cgroups Enforcement | CPU/Mem/PIDs | Disk I/O (`io.max`) | Disk Capacity Quota | Notes |
|---|---|---|---|---|---|
| **Ubuntu / Debian / RHEL (systemd + cgroups v2)** | `servix-compute.slice` + transient scopes | Enforced & read-back verified | Enforced on block major:minor when `io` controller delegated | Isolated directory size tracking (or filesystem project quota if enabled) | Primary target environment |
| **Non-systemd Linux (OpenRC + cgroups v2)** | Direct `/sys/fs/cgroup/servix-compute` | Enforced when controllers delegated | Enforced when `io` controller delegated | Isolated directory tracking | Automatic cgroupfs fallback |
| **cgroups v1 / nested unprivileged container** | Limited or read-only | Partially supported or unsupported | Unsupported | Unsupported | Reports unsupported dimensions; fails closed if required |

---

## 3. Upgrade & Rollback Procedures

### Upgrade (Phase 2 -> Phase 3)
1. Apply Prisma database migration (`pnpm --filter @servix/database db:migrate` or `prisma migrate deploy`).
2. Rebuild packages (`@servix/types`, `@servix/validation`, `@servix/permissions`, `@servix/events`, `@servix/database`, `@servix/api-client`) and apps (`api`, `host-agent`, `web`, `worker`, `mobile`).
3. Restart `servix-host-agent`, `servix-api`, `servix-worker`, `servix-web`.
4. All servers remain in `disabled` contribution state by default; no existing Phase 1/2 peer receives Compute scopes automatically.

### Rollback
1. **Immediate Runtime Disable (Zero Downtime):** Trigger Emergency Stop or set contribution mode to `disabled` on any node; `servix-compute.slice` diagnostics terminate cleanly and existing Phase 1/2 services remain unaffected.
2. **Code Rollback:** Deploy prior commit; additive `compute_*` tables do not alter Phase 1/2 schemas.

---

## 4. Measured Benchmarks & Verification Log

### Test Host Environment & Methodology
- **Hardware:** Intel(R) Core(TM) i5-6400T CPU @ 2.20GHz (4 logical CPUs, `x86_64`), 23,380 MiB total RAM (`18,212 MiB` available during run)
- **OS / Runtime:** Linux kernel `7.0.0-48-generic`, systemd 259, cgroups v2 unified hierarchy (`cpuset`, `cpu`, `io`, `memory`, `pids`), Node.js `v24.22.2`
- **Benchmark Script:** `node scripts/bench-compute.mjs` (averages over 20 capability detections, 10 hardware inventory polls, 50 protection state evaluations across dynamic CPU oscillations, and a 2-second bounded `cpu_quota_verify` diagnostic run at 400 millicores / 128 MiB cap)

| Metric | Measured Result | Notes |
|---|---|---|
| Host Capability Detection (`detectComputeCapabilities`) | `127.29 ms` avg | 20 iterations; includes cgroups v2, systemd slice, PSI, Docker, KVM/libvirt checks |
| Hardware Inventory Collection (`ComputeInventoryCollector.collect`) | `149.36 ms` avg | 10 iterations; CPU millicores, `MemAvailable`, deduplicated mounts, PSI, cgroup usage |
| Protection Evaluation (`ComputeProtectionEngine.evaluateOnce`) | `265.2 ms` avg | 50 iterations; includes critical service `systemctl` checks & atomic state persistence |
| Bounded Diagnostic End-to-End (2s CPU quota test + cleanup) | `3,858.5 ms` wall | Status `passed`, cleanup `verified`; measured `232` millicores under `400m` cap |
| Process Memory Footprint (`rssBeforeMb` -> `rssAfterMb`) | `66.8 MiB` -> `92.6 MiB` (`+25.8 MiB`) | Across full sampler + protection loop + diagnostic execution |

### Verified Automated Test Suites (Milestone 10)
- `pnpm --filter @servix/host-agent test`: **33 / 33 files passed (342 / 342 tests)**, including **7 / 7 real OS cgroups v2 & systemd enforcement tests** in `apps/host-agent/test/compute-enforcement.test.ts` (`cpu.max`, `memory.max` / `memory.high` / `memory.swap.max=0`, `pids.max`, `io.max` / `io.weight` workspace test, dynamic CPU throttling + emergency stop termination, autonomous offline protection engine transitions).
- `pnpm --filter @servix/api test:unit`: **6 / 6 files passed (23 / 23 tests)**, including 6 deterministic unit tests in `apps/api/test/unit/compute-calculator.spec.ts`.
- `apps/api/test/compute.e2e.ts`: **2 / 2 two-installation integration & security E2E tests passed** (independent DBs & API instances, disabled-by-default & Phase 2 `full_admin` isolation, peer grant + `compute:*` scope gating, pool sync, concurrent reservation double-allocation prevention `[200, 409]`, idempotent replay, renew/release, production confirmation gate, emergency stop + clear, peer revocation).
- `apps/api/test/connect.e2e.ts` & `apps/api/test/api-docs.e2e.ts`: **2 / 2 Connect E2E** and **6 / 6 OpenAPI E2E** tests passed (656 OpenAPI paths, `@servix/api-client` synchronized).
- `pnpm --filter @servix/mobile test`: **12 / 12 suites passed (61 / 61 tests)**.
- `./lang-sync.sh`: **281** new Compute keys synchronized cleanly across all **11** locale dictionaries (`en`, `ar`, `hi`, `ja`, `ko`, `my`, `ne`, `ru`, `si`, `vi`, `zh`).
- `pnpm lint && pnpm typecheck && pnpm --filter @servix/web build`: Passed cleanly (**23 / 23** Turbo lint/typecheck tasks; Next.js **59 / 59** routes compiled including all 7 `/compute/*` routes).
