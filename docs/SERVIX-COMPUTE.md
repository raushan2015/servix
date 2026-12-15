# Servix Compute — Architecture & Specification

Author: RAUSHAN KUMAR CHAUDHARY<br>
License: AGPL-3.0-only  
Compute Protocol Version: `1.0` (over Servix Connect `2.0`)

---

## 1. Purpose & Core Principles

Servix Compute is a **general-purpose cooperative computing platform**—not a CI/CD-specific workload manager. It enables independent, self-hosted Linux servers paired via **Servix Connect** to inventory their hardware, declare explicit resource contribution policies, expose authenticated capacity advertisements, atomically reserve capacity without overcommitment, enforce OS-level limits via Linux **cgroups v2** and **systemd**, and autonomously protect local production workloads.

**Long-Term Cooperative Objective:**
Connected servers act as symmetric peers: every server can both **contribute** idle resources and **consume** remote resources, with no mandatory permanent master or worker relationship. Future phases will build automatic overload detection, task splitting, work stealing, service replication, and workload migration atop this Phase 3 foundation. GitHub Actions and CI/CD runners are strictly optional future integrations, not core architectural dependencies.

**Non-negotiable principles:**
- Every server owns its physical resources and persists its own authoritative policy and reservation ledger in PostgreSQL.
- Symmetric peer model: any installation can act as contributor, consumer, or both under explicit policy and peer grants.
- Resource models, reservations, and OS-level cgroup enforcement remain **workload-agnostic** and independent of workload purpose.
- Execution backends (`restricted_host`, `docker`, `kvm_libvirt`, future optional `incus` or custom drivers) remain modular and extensible behind a common isolation contract.
- Contribution is **disabled by default** on every installation; enabling requires explicit administrator authorization + step-up authentication.
- Existing Phase 2 full-administration peer permissions do **not** automatically grant Compute contribution or diagnostic execution access.
- Resource advertisements are informational snapshots, never guaranteed allocations.
- Resource enforcement happens on the **destination host** before execution begins.
- Production protection runs locally inside `apps/host-agent` and continues functioning even when the API, PostgreSQL, Redis, or network is unreachable.
- Phase 3 permits only predefined, bounded diagnostic workloads; general-purpose remote job submission, overload offloading, and distributed scheduling remain in future phases.

---

## 2. System Architecture

```
  Web / Mobile UI (GlobalServerSelector + Compute Section)
         │
         ▼
  Servix API (apps/api/src/modules/compute) ──▶ PostgreSQL (Policy, Grants, Reservations, Allocations, Events)
         │                                  └──▶ Redis (Short-lived peer snapshot freshness / nonces)
         ├──▶ Peer Transport (Servix Connect: PeerAuthGuard + AES-256-GCM + Ed25519 + HMAC-SHA256)
         │
         ▼ (Unix socket: /run/servix/host-agent.sock, HOST_AGENT_TOKEN)
  Servix Host Agent (apps/host-agent/src/compute) [runs as root]
         ├── Inventory & Capability Fingerprinting (/proc, /sys/fs/cgroup, /proc/pressure, Docker, libvirt)
         ├── Local Protection Engine (autonomous loop, hysteresis, dynamic throttling, reclamation)
         ├── Enforcement Layer (servix-compute.slice / cgroups v2 cpu.max, memory.max, io.max, pids.max)
         └── Restricted Diagnostic Executor (allowlisted templates, unprivileged user / hardened Docker)
```

---

## 3. Normalized Units & Hardware Inventory

- **CPU:** Integer **millicores** (`1000 mCPU = 1 logical CPU-equivalent` of scheduling bandwidth over a 100ms period, not necessarily a dedicated physical core).
  - Effective CPU capacity respects pre-existing host/container cgroup quotas (`cpu.max` on root/parent cgroup if containerized) so nested virtual/container hosts never advertise unachievable CPU.
- **Memory:** Integer **bytes** using Linux `MemAvailable` (`/proc/meminfo`) for available RAM. Swap is tracked separately (`swapTotal`, `swapUsed`) and **never** counted as ordinary available RAM.
- **Storage:** Integer **bytes** across **explicitly approved workload storage paths** only, deduplicated by filesystem/device identity (`fsId` / major:minor) so bind mounts or sub-directories on the same filesystem are never double-counted. Production data directories are excluded by default.
- **Disk I/O:** Integer **bytes/second** (`diskReadBps`, `diskWriteBps`) and IOPS where supported, separate from storage capacity.
- **GPU:** Detected via `nvidia-smi`, `lspci -mm`, and `/sys/class/drm` (`vendor`, `model`, `deviceId`, `memoryTotalBytes`, `utilizationPct`, `driverAvailable`). Administrative eligibility is **disabled by default**; GPU scheduling is deferred to Phase 4.
- **Unsupported / Missing Telemetry:** Explicitly represented as `null` or `supported: false` with structured capability flags (`cgroupsVersion`, `controllers`, `systemdAvailable`, `psiSupported`, `dockerAvailable`, `kvmAvailable`, `libvirtAvailable`, `storageQuotaSupported`). Missing metrics are **never** fabricated as `0`.

---

## 4. Contribution Policies & Modes

Each installation persists one `ComputeContributionPolicy`:
- **Contribution Modes:**
  - `disabled`: Zero eligible capacity; all reservation requests rejected.
  - `fixed`: Up to configured `maxCpuMillicores`, `maxMemoryBytes`, `maxStorageBytes`, bounded by real available capacity and headroom.
  - `dynamic`: Automatically scales eligible contribution as `max(0, min(maxContribution, effectiveCapacity - nonSharedDemand - reservedHeadroom - committed - pendingReservations))`.
  - `scheduled`: Permits new admissions only during configured local-timezone time windows (evaluated in the destination server's timezone). **Window-close policy:** configurable `drain` (stop new admissions, let bounded active diagnostics finish within lease) or `reclaim` (gracefully terminate active diagnostics when window closes).
- **Policy Revision Control:** Every policy mutation increments `policyRevision`, records `lastModifiedByUserId`, emits `compute.*` audit events, and triggers host-agent enforcement re-sync (`lastAppliedRevision`, `lastAppliedState`).

---

## 5. Capacity Calculation & Eligibility

### 5.1 CPU Calculation
For a node with `effectiveCpuMillicores`, `nonSharedCpuMillicores` (total host CPU usage minus Servix-managed `servix-compute` cgroup usage), `reservedHeadroomMillicores` (`round(effective * minCpuHeadroomPct / 100)`), `committedCpuMillicores` (active allocations), and `pendingCpuMillicores` (accepted/active reservations not yet double-counted):
- `maxAllowed = min(policy.maxCpuMillicores, max(0, effectiveCpuMillicores - nonSharedCpuMillicores - reservedHeadroomMillicores))`
- `eligibleCpuMillicores = max(0, maxAllowed - committedAndPendingCpuMillicores)`
Notice shared cgroup CPU consumption is subtracted from total host utilization **before** computing `nonSharedCpuMillicores`, preventing double-subtraction of running shared workloads!

### 5.2 Memory & Storage Calculation
- **Memory:** `availableHeadroomAdjusted = max(0, availableMemoryBytes - policy.minAvailableMemoryBytes)` -> `eligibleMemoryBytes = max(0, min(policy.maxMemoryBytes - committedAndPendingMemoryBytes, availableHeadroomAdjusted - pendingUnstartedMemoryBytes))` (never overcommits; excludes swap).
- **Storage:** Computed strictly over approved storage pools (`maxStorageBytes` vs `poolFreeBytes - minFreeStorageBytes - committedAndPendingStorageBytes`).

### 5.3 Structured Eligibility Reason Codes
Zero eligible capacity is returned immediately with explicit reason codes when any of these apply:
`CONTRIBUTION_DISABLED`, `EMERGENCY_STOP_ACTIVE`, `NODE_OFFLINE`, `TELEMETRY_STALE`, `TELEMETRY_UNAVAILABLE`, `PEER_NOT_AUTHORIZED`, `UNSUPPORTED_ENFORCEMENT`, `CRITICAL_PRESSURE`, `CRITICAL_SERVICE_UNHEALTHY`, `SCHEDULE_INACTIVE`, `PROTECTION_CRITICAL`, `PROTECTION_RESTRICTED`, `MAX_WORKLOADS_REACHED`.

---

## 6. Resource Advertisements & Aggregate Pool

- **Exchange:** Authenticated via `PeerAuthGuard` (Ed25519 + HMAC-SHA256 + 60s clock window + 120s nonce dedup + AES-256-GCM sealing) over `POST /api/v1/connect/peer/compute/capacity` (pull) and optional push during sync.
- **Replay & Ordering:** Monotonic `snapshotSequence` + `snapshotTimestamp` + `validUntil` (`ttlSec`). Out-of-order snapshots are dropped; expired snapshots are immediately excluded from eligible pool totals.
- **Aggregate Pool:** Combines local node + directly connected authorized peers deduplicated by `installationId`. No transitive peer-of-peer import. CPU utilization across the pool is capacity-weighted (`sum(usedMillicores) / sum(effectiveMillicores)`).

---

## 7. Atomic Reservation & Allocation Accounting

- **Destination-Owned Authority:** Only the destination node creates and validates reservations inside a PostgreSQL transaction (`SERIALIZABLE` or `SELECT ... FOR UPDATE` on `ComputeContributionPolicy`).
- **Idempotency:** Unique index `(destinationInstallationId, requestingInstallationId, idempotencyKey)`.
- **States:** `requested -> accepted | rejected -> active -> released | expired | revoked | reconciling`.
- **Reconciliation Rule:** An expired or revoked reservation whose underlying `ComputeAllocation` is still running enters `reconciling`—resources are **not** returned to `eligibleCapacity` until host-agent verifies process exit, cgroup teardown, and temporary directory cleanup.

---

## 8. Linux Resource Enforcement & Isolation

- **Managed Hierarchy:**
  - **systemd hosts:** Dedicated `servix-compute.slice` configured via `systemctl set-property` + per-workload transient scopes (`systemd-run --scope --slice=servix-compute.slice ...`) or delegated sub-cgroups.
  - **Non-systemd / fallback:** Direct `/sys/fs/cgroup/servix-compute` unified v2 tree when controllers are delegated and writable.
- **Controllers Applied & Read-Back Verified:**
  - CPU: `cpu.max` (`quota period`), `cpu.weight`, `cpuset.cpus` (optional).
  - Memory: `memory.high`, `memory.max`, `memory.swap.max` (`0` by default), `memory.oom.group` (`1`).
  - Disk I/O: `io.max` (`MAJ:MIN rbps=... wbps=...`) and `io.weight`.
  - Process Limit: `pids.max`.
- **Isolation Modes (Diagnostics Only in Phase 3):**
  - `restricted_host`: Dedicated unprivileged user (`nobody` / `65534`), isolated `0700` temp directory under approved storage pool, stripped environment, `systemd-run`/cgroup v2 scope, strict timeout.
  - `docker`: Reuses existing Docker engine with `CgroupParent=servix-compute.slice`, `--cap-drop=ALL`, `--read-only`, `--network=none`, `--pids-limit`, `--memory`, `--memory-swap`, `--nano-cpus`, `--user 65534:65534`, never privileged, never mounting Docker socket or production paths.
  - `kvm_libvirt`: Capability detection only in Phase 3; future Phase 4 untrusted execution foundation.

---

## 9. Local Production Protection State Machine

Evaluated continuously inside `apps/host-agent/src/compute/protection/` (default 5s tick, fast 1s burst when active workloads exist):
```
  disabled ──(policy enabled)──▶ normal
     ▲                             │ (pressure / headroom warning)
     │                             ▼
  emergency_stop ◀──(manual)── restricted ──(sustained demand)──▶ throttling (live cpu.max / io.max reduction)
     │                             ▲                                   │ (critical CPU/mem/PSI/service unhealthy)
     │ (explicit admin resume)     │                                   ▼
     └───────────────────────▶ recovering ◀──(pressure clears)──── critical (stop new + terminate diagnostics + verify reclaim)
```
- **Hysteresis:** Entering `restricted` / `throttling` / `critical` reacts fast (e.g., 1–2 consecutive ticks for critical); exiting back through `recovering` requires sustained below-threshold readings for `recoveryStabilizationSec` (default 30s).
- **Emergency Stop:** Never clears automatically. Immediately rejects new reservations, withdraws eligible capacity, terminates all Servix-managed diagnostic scopes/containers, verifies cleanup, reconciles DB accounting, and logs audit events.

---

## 10. Future Cooperative Workload Engine Compatibility

Future phases will implement general-purpose cooperative workload execution (automatic overload detection, task splitting, work stealing, service replication, workload migration, and optional CI/CD or batch runners) directly on top of Phase 3:
- `ComputeNodeInventory` & `ComputeCapacitySnapshot` for symmetric peer capacity & pressure-aware placement scoring,
- `ComputeReservation` atomic workload-agnostic leases (extensible `workloadCategory`, `executionRuntime`, `workloadSpecRef` metadata) for multi-node claim coordination,
- `ComputeEnforcementService` (`servix-compute.slice`) & modular `IsolationDriver` (`restricted_host` / `docker` / `kvm_libvirt` / optional future `incus`) independent of workload purpose,
- `ProtectionEngine` for autonomous destination-side throttling, preemption, and reclamation.

---

## 11. Phase 4 — Cooperative Distributed Execution & Automatic Scheduling

Phase 4 elevates Servix Compute from resource pooling into a **general-purpose cooperative computing platform** ("cooperative brothers" model):
- **Symmetric Peer Equality:** Every installation runs the complete stack (`Workload Registry`, `Local Queue`, `Overload Detector`, `Cooperative Scheduler`, `Destination Admission Controller`, `Execution Engine`, `Protection Engine`). Every server can simultaneously **request assistance** when overloaded and **provide assistance** when idle—no permanent leader/worker hierarchy exists.
- **Workload-Agnostic Specifications:** Workloads declare general resource needs (`cpuMillicores`, `memoryBytes`, `storageBytes`, `arch`, `maxDurationSec`), explicit capability flags (`remotelyExecutable`, `independentlyExecutable`, `partitionable`, `parallelizable`, `restartable`, `stateless`, `preemptible`, etc.), runtime (`docker`, future `kvm_libvirt`), pinned digest image references, structured arguments, SHA-256 content-addressed inputs, and output path specs—never tied to CI/CD pipelines.
- **Autonomous Overload Detection:** Evaluates sustained CPU, memory, swap, PSI pressure, queue wait time, and backlog duration using hysteresis windows (`normal -> elevated_demand -> overloaded -> requesting_assistance -> recovering`). Overload never triggers forced live-process migration; only explicitly eligible pending workloads or safe preemptible batch tasks are distributed.
- **Configurable Cooperative Modes:** `disabled` (default), `manual`, `automatic_assistance`, `balanced_execution`, `local_preferred`. Consumption and contribution permissions remain independently opted in.
- **Loop & Ping-Pong Prevention:** Incoming remote attempts are marked non-forwardable (`hopCount >= 1`, `allowForwarding: false`), cooldown windows throttle repeated bounces between the same peer pairs, and destination per-peer active/rate quotas prevent any single origin from starving local or sibling workloads.
- **Safe Pending-Task Work Stealing:** When overloaded nodes have pending tasks queued (`work_steal_eligible`) and idle authorized nodes have verified spare capacity, PostgreSQL atomic claim transitions lock the task **before** local dispatch so two nodes can never execute the same task simultaneously.
- **Deterministic Protection & Unknown-Outcome Safety:** Host-agent enforcement and protection extend uniformly across all runtime drivers via `ComputeWorkloadRegistry`. When a network partition occurs, remote destinations continue running leases locally and clean up autonomously upon expiry/preemption; origins mark uncertain timed-out attempts `outcome_unknown` and require reconciliation before retrying non-idempotent work.

---

## 12. Phase 4.1 — Master Resource Sharing Switch, Network-Aware Distribution & Hardening

- **Master Resource Sharing Switch:** Every installation defaults to `resourceSharingEnabled: false` (`ComputeSchedulerConfig`). Administrators explicitly toggle sharing via `PUT /api/v1/compute/sharing` (choosing graceful `drain` or immediate `reclaim` when turning OFF). Local-only workloads and Servix Connect monitoring continue operating when sharing is OFF.
- **Conservative Execution Semantics:** Remotely distributable workloads must explicitly opt in via `sideEffects`, `idempotent`, `duplicateExecutionTolerant`, `stateOwnership`, `preemptionBehavior`, and `dataLocality` rather than assuming unknown commands are stateless or safely retryable.
- **Multi-Resource Overload & Network-Aware Placement:** Evaluates `cpu`, `memory`, `io` (`/proc/pressure/io` + `/proc/diskstats` `awaitMs`/`busyPct`), `storage`, `queue`, `network`, and `service_health`. `ComputeNetworkMonitorService` measures peer RTT, jitter, packet loss, and transfer throughput (`lan`/`vpn`/`internet`/`loopback`) and blocks offloading unless estimated remote completion time beats local completion time by at least `minEstimatedImprovementPct` (default `10%`) and `minEstimatedBenefitMs` (default `250 ms`).
- **Scalable Artifact Streaming & Controlled Image Prep:** Large inputs and outputs stream in SHA-256-verified chunks (`ComputeArtifactStore` CAS on host-agent storage) instead of loading binary blobs into API RAM or PostgreSQL; Docker image pulls are blocked by default (`allowImagePull: false`) unless matching destination registry/pattern allowlists and immutable `@sha256` digests.

---

## 13. Phase 5 — Intelligent Workload Splitting, Adaptive Planning & Stateless Service Replication

- **Versioned Application Adapter Contract (`ComputeAdapterRegistryService`):** Separates scheduler logic from application domain semantics via explicit capability analysis (`ComputeCapabilityAnalyzer`), compatibility checks, resource/transfer estimation, domain-safe partitioning, partial result verification, and deterministic checksummed aggregation. Built-in adapters cover `image_processing`, `dataset_processing`, and `media_processing`; unknown or side-effecting operations default strictly to `local_only`.
- **Whole-Workload & Adaptive Partition Planner (`ComputeLogicalWorkloadService`):** Evaluates five execution plans (`local_only`, `complete_remote_offload`, `local_plus_one_remote`, `local_plus_multi_remote`, `remote_only`) factoring network confidence (`measured` / `historical` / `estimated` / `unknown`), local CPU contention headroom, shared network bottlenecks, runtime prep overhead, and `minPartitionDurationMs` / `maxTransferOverheadPct` guardrails. Supports dry-run planning without reserving resources (`POST /api/v1/compute/plans/dry-run`) and pending partition re-planning (`POST /api/v1/compute/plans/:id/replan`).
- **DAG Stages & Fenced Aggregation (`dag-engine.ts`, `result-aggregator.ts`):** Persists stage dependencies (`prepare -> partition[..] -> aggregate -> validate`), enforces contiguous zero-gap/zero-overlap coverage, verifies SHA-256 digests and `claimVersion`/`attemptId` fencing before publishing final output.
- **Profiler & Conservative Straggler Detection (`ComputePerformanceProfilerService`):** Learns historical throughput and execution latency across installations and rejects automatic speculative duplication unless `speculativeExecutionEnabled: true` AND the workload explicitly declares `idempotent && duplicateExecutionTolerant && sideEffects === 'none'`.
- **Controlled Stateless Service Replication & L7 Routing (`ComputeServiceReplicationService`, `ComputeServiceLoadBalancerService`):** Rejects stateful services (`400 STATEFUL_SERVICE_REJECTED`), deploys isolated loopback-only container replicas (`127.0.0.1:<hostPort>:<servicePort>`), probes health endpoints, performs weighted/latency-aware L7 routing locally or across PeerAuth (`POST /api/v1/connect/peer/compute/services/forward`), supports graceful draining, and generates optional native HAProxy configuration snippets.
- **Disabled-by-Default Sub-Controls:** `resourceSharingEnabled`, `partitioningEnabled`, `serviceReplicationEnabled`, `serviceLoadBalancingEnabled`, and `speculativeExecutionEnabled` all default to `false` in PostgreSQL (`20261215000000_servix_compute_phase5`).

---

## 14. Final Phase — Unified Execution, KVM/libvirt Driver, L7 Ingress & Supported Migration

See [SERVIX-COMPUTE-FINAL.md](./SERVIX-COMPUTE-FINAL.md) for the complete Final Phase specification, defect closures, audit matrix, security gates, runbook, and post-edit verification/benchmark/3-VM results:
- **Real Isolated Partition Runner (`servix/compute-runner:v1` & `runner.mjs`):** Connects `ComputeLogicalWorkloadService` directly to real isolated `docker` / `kvm_libvirt` execution with mandatory SHA-256 partial artifacts, 5 built-in adapters (`dataset_processing`, `image_processing`, `media_processing`, `scientific_processing`, `file_processing`), and strict separation between `distributed_isolated` execution and `local_reference_verification`.
- **Disposable KVM/libvirt Driver (`apps/host-agent/src/compute/runtime/kvm-driver.ts`):** Provisions ephemeral QEMU/KVM domains with cgroup v2 CPU/memory enforcement, lease deadlines, and verified workspace/overlay cleanup.
- **Authenticated HTTP L7 Service Ingress, Fail-Closed GPU & Supported Migration:** Serves live HTTP traffic via `/api/v1/compute/services/:id/ingress` (`ComputeServiceLoadBalancerService`) with smooth weighted round-robin routing, allowlisted headers, and bounded bodies; enables fenced `restart_relocation` migration (`ComputeWorkloadMigrationService` with positive destination verification and source preservation) while keeping `checkpoint_relocation`, `stopped_container_relocation`, `kvm_vm_migration`, and GPU execution/VRAM pooling disabled fail-closed. All master/feature toggles default to `false` (`20261216000000_servix_compute_final`).
