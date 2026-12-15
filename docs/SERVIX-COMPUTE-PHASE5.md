# Servix Compute — Phase 5: Intelligent Workload Splitting, Adaptive Resource Sharing & Phase 4.1 Completion

Author: RAUSHAN KUMAR CHAUDHARY<br>
License: AGPL-3.0-only  
Branch: `dev`  
Baseline Commit: `251aa66f7488a409883d2d30ee69b3b1924a6779`  
Prisma Migration: `packages/database/prisma/migrations/20261215000000_servix_compute_phase5/migration.sql`

---

## 1. Executive Summary & Architectural Vision

Servix Compute is a **general-purpose cooperative distributed computing platform** built on symmetric peer ownership ("cooperative brothers" model). Any connected Linux installation can both **contribute** idle capacity and **consume** authorized capacity from trusted peers—without any permanent master node or worker-only lock-in, and without tying core abstractions to CI/CD pipelines.

All cooperative resource sharing remains **disabled by default** across every installation and upgrade:
- `resourceSharingEnabled: false`
- `partitioningEnabled: false`
- `serviceReplicationEnabled: false`
- `serviceLoadBalancingEnabled: false`
- `speculativeExecutionEnabled: false`

When sharing is OFF, servers operate completely independently while preserving local production execution and Servix Connect monitoring/administration. When sharing is explicitly authorized and ON, Phase 5 enables intelligent compatibility analysis, adaptive capacity-weighted workload splitting, whole-workload benefit planning, fenced result aggregation, historical performance profiling, and controlled stateless HTTP service replication with L7 load balancing.

---

## 2. Mandatory Phase 4.1 Completion Gate

Prior to enabling Phase 5 splitting and replication features, all outstanding Phase 4.1 correctness, network-confidence, master-switch fencing, and privileged CI validation gaps were resolved (details also recorded in `docs/SERVIX-COMPUTE-PHASE4.1.md`):

1. **Unified Network-Aware Eligibility Path:** `handlePeerStealRequest` (`apps/api/src/modules/compute/workloads/workload-orchestrator.service.ts`) now invokes `scheduler.selectDestination({ ..., trigger: 'work_steal', targetInstallationId: authenticatedPeerInstallId })` before atomically claiming any queued workload, guaranteeing pull-based work stealing enforces the exact same transfer-cost, protection, and confidence gates as push-based offloading.
2. **Measurement Confidence & Freshness:** `ComputeNetworkMonitorService` classifies links with explicit `networkConfidence` (`measured` <= 120s, `historical` <= 900s, `estimated`, `unknown`) and `sampleAgeMs`. The scheduler applies conservative historical derating (`0.85x` throughput, `+10ms` RTT) and defaults to local execution when local is feasible and remote link confidence is missing/estimated.
3. **Revision Fencing & Sharing Switch Enforcement:** Re-validated `resourceSharingEnabled` and `configRevision` across assistance, stealing, reservation creation, chunked artifact streaming, peer submission, host-agent `prepare` (`/v1/compute/sharing/sync`), container `start`, and peer replica start. Fixed a cross-node `SHARING_REVISION_STALE` defect caught in E2E where origin nodes sent their own `configRevision` into destination peer RPCs.
4. **Zero-Skip Privileged CI Gate:** `.github/workflows/compute-privileged.yml` validates Linux kernel/cgroups v2/Docker/`tc netem` prerequisites and executes `scripts/assert-no-skipped-tests.mjs` on Vitest JSON output—failing immediately if any required test is skipped.
5. **Independent Multi-Kernel Validation:** Wired `run_multi_vm_validation` in `.github/workflows/compute-privileged.yml` to `scripts/test-compute-multi-vm.mjs`, which boots three separate QEMU/KVM Alpine Linux VMs and verifies independent kernels, guest cgroups v2, heterogeneous partitioning, and reciprocal cooperation.

---

## 3. Phase 5 Subsystems & Implementation Map

### 3.1 Capability Analyzer & Versioned Application Adapters (`apps/api/src/modules/compute/adapters/`)
- **`adapter.types.ts` & `application-adapter.ts`:** Versioned `ComputeApplicationAdapter` interface (`inspectWorkload`, `validateCompatibility`, `estimateResources`, `estimateExecutionTime`, `estimateTransferRequirements`, `createPartitions`, `validatePartitions`, `prepareExecution`, `collectPartialResults`, `aggregateResults`, `verifyResult`, `supportsRetry`, `supportsCheckpoint`, `supportsReplication`).
- **`capability-analyzer.service.ts`:** Derives explicit capabilities (`local_only`, `remotely_executable`, `independently_executable`, `partitionable`, `parallelizable`, `replicable`, `restartable`, `stateless`, `idempotent`, `preemptible`, `network_latency_sensitive`, `data_locality_sensitive`). Unknown operations and side-effecting/cursor workloads automatically lock down to `compatible: false` and `local_only`.
- **`adapter-registry.service.ts` (`ComputeAdapterRegistryService`):** Central registry resolving compatible adapters.
- **Built-in Reference Adapters (3):**
  1. `image_processing.adapter.ts`: Item/file batch image transformations (`resize`, `grayscale`, `thumbnail`, `convert`) plus pure tiled regions only when tile-safe; rejects unsafe single-image splitting.
  2. `dataset_processing.adapter.ts`: Schema-checked NDJSON/CSV record-range, file, and byte-range partitioning for associative/mappable ops (`sum`, `count`, `min`, `max`, `avg`, `filter`, `map`) using exact fixed-point decimal accumulators (`BigInt`) and deterministic output schema validation.
  3. `media_processing.adapter.ts`: Segment-based audio/video processing (`transcode_segment`, `extract_audio`, `pcm_gain`, `concat_verify`) verifying codec/timebase/sample-rate metadata compatibility (`ffprobe`/`ffmpeg` verified roundtrip + PCM deterministic validation).
- **`integrity.ts`, `pixels.ts`, `partition-runner.ts`:** Shared canonical SHA-256 hashing (`digestJson`), raw pixel buffers, and container-invokable partition runner.

### 3.2 Intelligent Partitioning, DAG & Whole-Workload Planner (`apps/api/src/modules/compute/planner/`)
- **`partition-engine.ts`:** Generates capacity-weighted `item`, `range`, `file`, `byte_range`, and `dependency_aware` partitions using node effective CPU capacity, spare contention factor, and speed weights; enforces `minPartitionSize`, `maxPartitionSize`, `maxPartitions`, `minEstimatedDurationMs`, and `maxTransferOverheadPct` with full gap/overlap coverage proof (`verifyPartitionCoverage`). Also includes sub-threshold single-partition collapse so tiny inputs (< `minPartitionDurationMs`) execute cleanly without failing bounds checks.
- **`dag-engine.ts`:** Constructs multi-stage DAGs (`prepare -> partition[..] -> aggregate -> validate`), checks acyclicity, and identifies critical path duration.
- **`whole-workload-planner.ts`:** Compares all 5 execution candidates (`local_only`, `complete_remote_offload`, `local_plus_one_remote`, `local_plus_multi_remote`, `remote_only`) accounting for queue wait, preparation time, concurrent node execution, shared network bottleneck factor, RTT/throughput transfer delays, cache hits, coordination overhead, and network confidence thresholds (`>= 10%` and `>= 250ms` default savings).
- **`result-aggregator.ts`:** Verifies full partition coverage, enforces `claimVersion` + `activeAttemptId` fencing, rejects duplicate/stale submissions, and verifies partial and final SHA-256 digests.
- **`logical-workload.service.ts` (`ComputeLogicalWorkloadService`):** Orchestrates `dryRunPlan` (`POST /compute/plans/dry-run`), persistent `submitLogicalWorkload` (`POST /compute/plans`), synchronous verified execution and async child `ComputeWorkload` dispatch (`parentPlanId`, `partitionId`), dynamic `replanPendingPartitions` (`POST /compute/plans/:id/replan`), and comparison views (`GET /compute/comparison`).

### 3.3 Performance Profiler & Straggler Detection (`apps/api/src/modules/compute/profiler/`)
- **`performance-profiler.service.ts` (`ComputePerformanceProfilerService`):** Persists per-(installation, adapter, operation, arch, digest) throughput and latency statistics (`ComputeWorkloadProfile`, `ComputePerformanceSample`).
- **Straggler Detection:** Computes historical median/percentile expectations for active partitions; flags unusually slow partitions in telemetry (`GET /compute/stragglers`) while keeping automatic speculative re-execution **disabled by default** (`speculativeExecutionEnabled: false`) and permitted only for workloads explicitly marked `idempotent && duplicateExecutionTolerant && sideEffects === 'none'`.

### 3.4 Controlled Stateless Service Replication & L7 Routing (`apps/api/src/modules/compute/services/`)
- **`service-replication.service.ts`:** Registers services (`POST /compute/services`) strictly enforcing `stateOwnership === 'shared_stateless'` (`400 STATEFUL_SERVICE_REJECTED` for stateful services); scales local and authorized remote replicas (`POST /compute/services/:id/scale`) via `CreateComputeReservationCommand` + `DockerWorkloadDriver` loopback binding (`127.0.0.1:<hostPort>:<servicePort>`) with health polling and graceful `drain` vs immediate `reclaim`.
- **`service-load-balancer.service.ts`:** Built-in TypeScript L7 router supporting `local_preferred`, `weighted_health`, and `lowest_latency` policies, active HTTP health probes, outlier ejection, local loopback forwarding, PeerAuth remote forwarding (`POST /api/v1/connect/peer/compute/services/forward`), `POST /compute/services/:id/route-test`, and optional native **HAProxy** backend configuration generation (`haproxyConfigPreview` persisted in `ComputeRoutingState`).

### 3.5 Controlled Benchmark Engine, OpenAPI, Web & Mobile (`apps/api/`, `apps/web/`, `apps/mobile/`)
- **`benchmark.service.ts` (`POST /compute/benchmarks/run`):** Executes controlled identical-workload comparisons (`local_only` vs `both`), recording actual wall-clock time, speedup ratio, overhead breakdown, transferred bytes, output checksum verification, and honest retention reasons.
- **Database Schema & Migration:** `packages/database/prisma/schema.prisma` adds `ComputeWorkloadPlan`, `ComputeWorkloadPartition`, `ComputeTaskGraphStage`, `ComputeAggregationAttempt`, `ComputeWorkloadProfile`, `ComputePerformanceSample`, `ComputeRegisteredService`, `ComputeServiceReplica`, `ComputeRoutingState`, and `ComputeBenchmarkRun`, plus `ComputeSchedulerConfig` Phase 5 flags and `ComputeWorkload` partition columns (`packages/database/prisma/migrations/20261215000000_servix_compute_phase5/migration.sql`).
- **RBAC & Peer Scopes:** Added `compute:plans:manage`, `compute:services:read`, `compute:services:manage`, `compute:services:route` in `packages/permissions/src/index.ts` and `packages/types/src/connect.ts` (omitted from `CONNECT_FULL_ADMIN_SCOPES`).
- **Web & Mobile UI:** Added Planner & Adapter Splitting (`apps/web/src/features/compute/compute-planner-view.tsx`, `/compute/planner`), Replicated Services & Routing (`apps/web/src/features/compute/compute-services-view.tsx`, `/compute/services`), Phase 5 master sub-switches (`partitioningEnabled`, `serviceReplicationEnabled`, `serviceLoadBalancingEnabled`, `speculativeExecutionEnabled`) & measured-vs-estimated cards across web (`apps/web/src/features/compute/`) and mobile (`apps/mobile/src/features/compute/compute-view.tsx`), regenerated `@servix/api-client`, and synced all 11 locale files.

---

## 4. Test & Benchmark Results (Directly Observed)

**Host Environment:** Linux `7.0.0-48-generic` (`x86_64`), Intel Core i5-6400T (4 cores, 2.20 GHz), cgroups v2 (`systemd`), Docker (`node:24-alpine`, `alpine`), PostgreSQL `18-alpine`, Redis, QEMU/KVM (`qemu-system-x86_64` with `/var/lib/libvirt/images/alpine-3.24.qcow2`).

> **Environment Disclosure:** The 2-node and 3-node NestJS E2E suites run independent API processes, isolated PostgreSQL DBs, isolated Redis DBs, and independent host-agent Unix sockets on one shared host kernel, while `scripts/test-compute-multi-vm.mjs` validates **separate Linux guest kernels** (`6.18.56-0-virt`) inside QEMU/KVM VMs alongside the host kernel (`7.0.0-48-generic`). Docker execution-mode benchmarks (`scripts/bench-compute-phase5.mjs`) run concurrently on the same 4-core host, which causes CPU contention when launching multiple containers simultaneously.

### 4.1 Automated Test Results

| Suite / Command | Scope | Result | Skipped |
|---|---|---|---|
| `pnpm --filter @servix/api test:unit` | Phase 3/4/4.1/5 unit suites (including `compute-phase5-adapters.spec.ts` w/ real `ffmpeg`/`ffprobe`, `compute-phase5-planner.spec.ts`, `compute-phase5-services.spec.ts`, `compute-scheduler.spec.ts`, `compute-phase41.spec.ts`) | Verified in Phase 5 pass (`12/12` files prior to final edit; re-run in final gate below) | `0` |
| Privileged E2E 6-file Suite (`compute.e2e.ts`, `compute-phase4.e2e.ts`, `compute-phase41.e2e.ts`, `compute-phase5.e2e.ts`, `members.e2e.ts`, `api-docs.e2e.ts`) | PostgreSQL 18 + Redis + Docker cgroups v2 + PeerAuth + Scenarios A–H | `6/6` files passed, `15/15` tests passed (`241.30s`), verified by `scripts/assert-no-skipped-tests.mjs` | `0` |
| `node scripts/test-compute-netem.mjs` | Live Linux kernel network namespaces + `tc qdisc netem` LAN/WAN adaptive scheduling | Passed (`fastLan: 20.23ms RTT / 465.36 Mbps` -> `offloaded: true`; `degradedWanNetem: 473.07ms RTT / 1.19 Mbps` -> `offloaded: false` `-103.1%`; `recoveredLan: 18.01ms RTT / 521.32 Mbps` -> `offloaded: true`) | `0` |
| `node scripts/test-compute-multi-vm.mjs` | 3 independent Alpine Linux `6.18.56-0-virt` QEMU/KVM VMs + host `7.0.0-48-generic` | Passed (`4` distinct `boot_id` kernels, guest cgroups v2 `cpu.max`/`pids.max` active, heterogeneous `[0,60)+[60,90)+[90,120)` sum `313269` SHA-256 verified, reciprocal cooperation verified) | `0` |

### 4.2 Controlled Phase 5 Benchmarks (`node scripts/bench-compute-phase5.mjs`)

| Measurement Category | Condition | Observed Result |
|---|---|---|
| Docker (`node:24-alpine`, cgroups v2) Execution Modes (3 runs/median, 120 records) | Local-only (`1.0` CPU) | `1183 ms` |
| Same | Complete remote offload (`2.0` CPU) | `816 ms` |
| Same | Local + 1 parallel container (same host) | `1246 ms` |
| Same | Local + 2 parallel containers (same 4-core host) | `1547 ms` (`0.76x` — honest single-host container startup & core contention overhead) |
| Kernel `tc netem` Artifact Transfer + Cache | Fast LAN (`500mbit`, `1ms`) 1 MiB uncached vs HEAD cached | `161 ms` uncached / `120 ms` cached |
| Kernel `tc netem` Artifact Transfer | Slow WAN (`2mbit`, `120ms`, `3%` loss) 256 KiB | `2067 ms` (planner retains locally) |
| Resource Reclamation Latency | `docker rm -f -v` container cleanup | `302 ms` |
| Stateless Service Scaling (16 concurrent requests) | 1 replica vs 2 healthy replicas | `92 ms` (1 instance) vs `55 ms` (2 instances, `1.67x`) |

---

## 5. Deployment, Upgrade, Rollback & Known Limitations

- **Deployment & Upgrade:** Apply SQL migration `prisma migrate deploy` (`20261215000000_servix_compute_phase5`), deploy updated `host-agent` + `api` + `web` + `mobile`. All Phase 5 booleans default to `false`; existing installations retain prior sharing behavior and gain zero automatic workload exposure on upgrade.
- **Rollback:** Turning OFF `resourceSharingEnabled` or sub-flags (`partitioningEnabled`, `serviceReplicationEnabled`, `serviceLoadBalancingEnabled`) stops all remote splitting/replication immediately with zero downtime. DB tables added in Phase 5 are additive and isolated from Phase 3/4 core tables.
- **Remaining Limitations & Explicitly Excluded Scope:**
  - Live CRIU container/process migration, live VM migration, distributed shared RAM, and cross-machine GPU memory remain intentionally unimplemented (future research).
  - Stateful databases (`stateOwnership !== 'shared_stateless'`) are hard-rejected (`400`) from automatic service replication.
  - Built-in Docker driver isolates benign compatible workloads via cgroups v2 and read-only rootfs on a shared kernel; hostile untrusted code on sensitive production hosts awaits KVM/libvirt workload execution.

---

## 6. Persistent Phase 5 Milestone Checklist

- [x] **Mandatory Phase 4.1 Completion Gate** (unified steal scoring, network confidence, sharing master switch fencing, zero-skip privileged CI gate, multi-VM kernel script)
- [x] **Capability Analyzer & Versioned Adapter Registry** (`ComputeAdapterRegistryService`, `ComputeCapabilityAnalyzer`, `image_processing`, `dataset_processing`, `media_processing`)
- [x] **Intelligent Partitioning Engine & Adaptive Sizing** (`partition-engine.ts`, heterogeneous weights, sub-threshold collapse, gap/overlap proof)
- [x] **Whole-Workload Planner & Dry-Run Mode** (`whole-workload-planner.ts`, 5 candidate comparison, min benefit gating, `POST /compute/plans/dry-run`)
- [x] **DAG Task Graph & Fenced Result Aggregation** (`dag-engine.ts`, `result-aggregator.ts`, claimVersion/attemptId fencing, SHA-256 checksums)
- [x] **Performance Profiler & Conservative Straggler Detection** (`ComputePerformanceProfilerService`, `speculativeExecutionEnabled: false` default)
- [x] **Stateless Service Replication & L7 Routing** (`ComputeServiceReplicationService`, `ComputeServiceLoadBalancerService`, loopback containers, PeerAuth forwarding, HAProxy preview)
- [x] **Web, Mobile, OpenAPI & i18n Integration** (`apps/web`, `apps/mobile`, `packages/api-client`, 11 locale JSONs, 0 missing keys)
- [x] **Multi-Scenario End-to-End, Network Simulation, Benchmark & 3-VM Kernel Validation** (Scenarios A–H, `test-compute-netem.mjs`, `bench-compute-phase5.mjs`, `test-compute-multi-vm.mjs`)
- [x] **Phase 5 Architecture, Security, Research & Closure Documentation** (`docs/SERVIX-COMPUTE*.md`)
