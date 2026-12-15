# Servix Compute — Phase 4 Implementation Specification & Progress Checklist

Author: RAUSHAN KUMAR CHAUDHARY<br>
License: AGPL-3.0-only  
Base Commit: `5601404a2efb4308e1773073c54043a955d5532b` (Phase 3)  

---

## 1. Architecture Overview

Servix Compute Phase 4 transforms connected Servix installations into a **symmetric, workload-agnostic cooperative computing fabric**:

```mermaid
flowchart LR
  Origin["Origin Installation\nWorkload Registry + Queue + Overload Detector"] -->|"Sealed Assist Request / Reserve"| Guard["Destination PeerAuthGuard + Grant Check"]
  Guard --> Admission["Destination Admission Controller\n(Serializable / FOR UPDATE)"]
  Admission --> Transfer["SHA-256 Content-Addressed Artifact Transfer\n(Bounded 0700 Workspace)"]
  Transfer --> Exec["Host-Agent WorkloadRegistry\n(DockerWorkloadDriver + cgroups v2)"]
  Exec -->|"Pressure / Emergency Stop"| Protect["Autonomous Local Protection Engine\n(Preemption + Reclamation + Verify)"]
  Exec -->|"Verified Outputs + Manifest"| Results["Origin Workload Result Manager"]
```

---

## 2. Phase 4 Milestone Progress Checklist

- [x] **Milestone 1 — Phase 3 Audit & Hardening:**
  - Strict structured cleanup proof in `ReleaseComputeReservationCommand` (`remainingPids === 0 && cgroupRemoved && workspaceRemoved && containerRemoved`).
  - Honest host-verified startup & periodic reconciliation in `ComputePolicyService` and `apps/host-agent/src/compute/protection/engine.ts`.
  - Destination-bound reservation authorization (`authorizeReservation`) + `FOR UPDATE` transactional serialization in `RenewComputeReservationCommand` and `ReleaseComputeReservationCommand`.
  - Protection engine generalization via `ManagedWorkloadExecutor` & `ComputeWorkloadRegistry`.
  - Regression suites: `apps/api/test/unit/compute-hardening.spec.ts` (29/29) & `apps/host-agent/test/compute-hardening.test.ts` (8/8).
- [x] **Milestone 2 — Workload Contracts & Persistence**
  - Shared workload-agnostic contracts (`@servix/types`, `@servix/validation`, `@servix/permissions`, `@servix/events`) + 8 additive Phase 4 Compute scopes (strictly separated from `CONNECT_FULL_ADMIN_SCOPES`).
  - Additive Prisma schema & SQL migration (`20261211215000_servix_compute_phase4`): `ComputeSchedulerConfig`, `ComputeWorkloadBatch`, `ComputeWorkload`, `ComputeWorkloadDependency`, `ComputeExecutionAttempt`, `ComputeArtifact`, `ComputeWorkloadEvent`, `ComputeSchedulingDecision`, `ComputeAssistanceSession` with PostgreSQL RLS and retention pruning.
- [x] **Milestone 3 — Isolated Local Execution**
  - Host-agent `DockerWorkloadDriver` (pinned `@sha256` digests, `65534:65534`, `--cap-drop=ALL`, `no-new-privileges`, `--read-only`, `--network=none|restricted_egress`, bounded tmpfs `outputs`/`tmp`, ephemeral `0600` `--env-file` deleted immediately post-create, cgroup v2 readback + confirmed-exit `ENODEV`/`ENOENT` race safety, SHA-256 content-addressed artifact cache with symlink/hardlink rejection).
- [x] **Milestone 4 — Secure Remote Execution & Assistance Protocol**
  - Encrypted & Ed25519/HMAC-authenticated peer routes (`/api/v1/connect/peer/compute/*`) via `PeerAuthGuard`, per-peer inbound concurrency quotas (`maxInboundPerPeer`), anti-loop enforcement (`hopCount === 0` forwarding block), and `ComputeAssistanceSession` accounting.
- [x] **Milestone 5 — Autonomous Overload Detector**
  - Multi-signal `evaluateOverloadState` with sustained-sample thresholds, hysteresis, cooldowns, and queue wait pressure (`normal`, `elevated_demand`, `overloaded`, `requesting_assistance`, `receiving_assistance`, `recovering`).
- [x] **Milestone 6 — Cooperative Scheduler**
  - Deterministic multi-factor `scoreCandidateNodes` considering CPU/RAM headroom, PSI pressure, queue depth, input transfer latency, estimated execution benefit, runtime & architecture compatibility, failure penalties, and explainable `ComputeSchedulingDecision` records.
- [x] **Milestone 7 — Batch Execution & Safe Pending-Task Work Stealing**
  - DAG cycle detection (`validateWorkloadDependencies`), deterministic batch orchestration (`SubmitComputeBatchCommand`), and transactional `FOR UPDATE SKIP LOCKED` pending-task work stealing (`handlePeerStealRequest`).
- [x] **Milestone 8 — Production Protection, Preemption & Crash Recovery**
  - Unified `ManagedWorkloadExecutor` emergency-stop/protection preemption propagation, transient admission deferral without burning retries (`peerBackoffUntil`), `outcome_unknown` split-brain safety, internal destination reservation release (`ReleaseComputeReservationCommand.executeInternal`), and `reconcileDetachedLocalAttempt` across destination API restarts.
- [x] **Milestone 9 — Web & Mobile Phase 4 UI + Localization**
  - Native Compute views & tabs (`Workloads`, `Cooperation`, `Scheduler`) in `apps/web` and `apps/mobile`, generated `@servix/api-client` OpenAPI types, and full `lang-sync.sh` translation sync across all 11 supported locales.
- [x] **Milestone 10 — Multi-Node E2E, Failure/Security Matrix, Overhead Benchmarks & Documentation**
  - 3-installation real-Docker cooperative E2E (`apps/api/test/compute-phase4.e2e.ts`), unit suites, and reproducible Phase 4 benchmark (`scripts/bench-compute-phase4.mjs`) verified after final implementation edits.

---

## 3. Compatibility, Upgrade & Rollback

- **Backward Compatibility:** Phase 1/2/3 peers continue operating undisturbed; Phase 4 adds strictly additive tables (`20261211215000_servix_compute_phase4`), new optional peer endpoints under `/api/v1/connect/peer/compute/*`, and opt-in Phase 4 `compute:*` scopes.
- **Upgrade Procedure:** Apply additive Prisma migration (`prisma migrate deploy`), rebuild `@servix/types`, `@servix/validation`, `@servix/permissions`, `@servix/events`, `@servix/database`, `apps/api`, `apps/host-agent`, `apps/web`, and `apps/mobile`, then enable contribution/scheduling explicitly per installation.
- **Rollback Procedure:** Set local scheduler mode & contribution policy to `disabled` (which activates fail-closed admission and drains/terminates active managed allocations), without dropping historical audit or ledger tables.

---

## 4. Measured Benchmarks & Multi-Installation Verification Results

### Test Hardware & Runtime Environment
- **CPU:** Intel(R) Core(TM) i5-6400T CPU @ 2.20GHz (4 logical CPUs, `x86_64`)
- **Memory:** 24,516,354,048 bytes (~22.8 GiB RAM, `MemTotal: 23941752 kB`)
- **OS / Kernel:** Linux `7.0.0-48-generic` (`x86_64`)
- **Node.js:** `v24.22.2`
- **Container Image:** `alpine@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc` (real cgroups v2 + isolated tmpfs bind mounts, `--network=none`, `--read-only`, `65534:65534`)

### Control-Plane & Runtime Microbenchmarks (`node scripts/bench-compute-phase4.mjs`)
- **Overload Detector (`evaluateOverloadState`, 5,000 iterations):**
  - P50: `0.718 µs` | P95: `2.527 µs` | Max: `1139.887 µs`
- **Scheduler Candidate Scoring (`scoreCandidateNodes`, 1,000 iterations each):**
  - 1 node: P50 `0.002117 ms` | P95 `0.002438 ms` | Max `0.301693 ms`
  - 5 nodes: P50 `0.002526 ms` | P95 `0.002745 ms` | Max `0.225626 ms`
  - 10 nodes: P50 `0.005488 ms` | P95 `0.014572 ms` | Max `2.589573 ms`
- **Real Isolated Docker Container Lifecycle (10 arithmetic workloads, prepare + start + exit + SHA-256 output collect + terminate):**
  - Sequential (concurrency 1): `15,455.587 ms` wall time (`10/10` completed; lifecycle P50 `1,178.457 ms`, P95 `3,997.392 ms`; cleanup P50 `230.084 ms`, P95 `322.773 ms`)
  - Parallel (concurrency 4): `5,797.232 ms` wall time (`10/10` completed; lifecycle P50 `1,771.3 ms`, P95 `2,485.253 ms`; cleanup P50 `283.907 ms`, P95 `384.193 ms`) — `2.67x` throughput speedup vs sequential
- **Benchmark Process Memory RSS Delta:** `19,587,072` bytes (~`18.68 MiB`, from `63,090,688` to `82,677,760` bytes)

### 3-Installation End-to-End Cooperative Suite (`apps/api/test/compute-phase4.e2e.ts`)
- **Environment:** 3 independent API processes (`Node A`, `Node B`, `Node C`) on isolated PostgreSQL databases, isolated Redis DBs (`/11`, `/12`, `/13`), and 3 real host-agent Unix sockets enforcing real Docker + cgroups v2 isolation.
- **Security & Isolation Checks:** Passed (`42,706 ms`): privilege separation (`CONNECT_FULL_ADMIN_SCOPES` rejected from Compute workloads), unpinned `:latest` image rejection, artifact `../` path traversal rejection, DAG unknown-dependency rejection, and cross-organization isolation.
- **Local Baseline vs. 100-Task Cooperative Batch & Fault Recovery:** Passed (`110,298 ms` total test duration):
  - **Local baseline (4 real Docker containers on Server A):** `5,623 ms` (`~1,406 ms/task` amortized)
  - **Cooperative batch (100 independent arithmetic Docker containers across Servers A/B/C with SHA-256 deterministic output verification and zero dangling reservations):** `84,412 ms` (`~844 ms/task` amortized — `1.67x` amortized speedup including encrypted Connect reservations, artifact transfers, and quota backpressure recovery on Server C)
  - **Production Protection Preemption:** Emergency stop on Server B terminated active workload containers, preserved `preempted` state cleanly, and safely redistributed retryable work to Server C (`completed`).

---

## 5. Phase 4.1 Hardening, Master Resource Sharing & Network-Aware Extensions

See [SERVIX-COMPUTE-PHASE4.1.md](./SERVIX-COMPUTE-PHASE4.1.md) for the complete audit matrix, Phase 4.1 fixes, and empirical validation measurements. Key additions layered atop Phase 4 (additive migration `20261214000000_servix_compute_phase4_1`):
- **Master Resource Sharing Switch (`PUT /api/v1/compute/sharing`):** Persistent `resourceSharingEnabled` boolean defaulting to `false`, overriding all incoming and outgoing peer Compute sharing while preserving local-only execution and Servix Connect monitoring/administration.
- **Conservative Workload Safety Defaults:** `local_only`, `maxRetries: 0`, `workStealEligible: false`, `sideEffects: 'unknown'`, `idempotent: false`, `duplicateExecutionTolerant: false`, `stateOwnership: 'external_stateful'`, `dataLocality: 'strict_local'`.
- **Network-Aware Completion-Time Scheduling & Dry-Run (`POST /api/v1/compute/scheduler/dry-run`):** Weighs measured peer RTT/jitter/loss/throughput (`ComputeNetworkMonitorService`) against local queue & compute time with conservative `>= 10%` and `>= 250ms` benefit gates.
- **Scalable Chunked Streaming Artifacts & Policy-Controlled Image Prep:** CAS SHA-256 disk storage (`ComputeArtifactStore`) + encrypted peer streaming and `DockerImagePreparer` digest/allowlist enforcement (`allowImagePull: false` default).
- **Autonomous Destination Lease Enforcement & Genuine Autonomous Loop:** Persisted host-agent leases (`enforceExpiredLeases`) plus autonomous push offload + idle-node pull work stealing (`attemptWorkStealing`).
  - **Network Disconnect & Crash Recovery:** Killing Server C during execution transitioned origin attempt to `outcome_unknown` (halting unsafe retries for non-preemptible/stateful work); restarting Server C reconciled detached host-agent execution via `reconcileDetachedLocalAttempt` and completed cleanly.
  - **Symmetric Cooperation (`B → A`):** Role reversal verified with Server B submitting work executed inside isolated containers on Server A.
