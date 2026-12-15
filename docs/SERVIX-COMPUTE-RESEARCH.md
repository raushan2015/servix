# Servix Compute — Open-Source Architecture & Mechanism Research

Author: RAUSHAN KUMAR CHAUDHARY<br>
License: AGPL-3.0-only  
Module: Servix Compute (Phase 3 — Resource Pool, Resource Enforcement & Production Protection)

---

## 1. Executive Summary

Before implementing Servix Compute Phase 3, eight reference open-source systems and kernel subsystems were researched at the source-code, configuration, test, and licensing levels. Servix is a lightweight, self-hosted, peer-to-peer server management platform (AGPL-3.0-only) written in TypeScript/Node.js (`apps/api`, `apps/host-agent`, `apps/worker`, `apps/web`, `apps/mobile`) backed by PostgreSQL, Prisma, and Redis.

**Primary Architectural Synthesis:**
1. **Owner-first policy model (from HTCondor):** Every node owns its hardware, starts with contribution disabled, and evaluates local admission, throttling, preemption/reclamation, and recovery hysteresis autonomously without trusting external schedulers.
2. **Reserved vs. allocatable separation & fingerprinting (from Nomad — conceptual only due to BSL 1.1):** Distinguish physical hardware capacity, node-reserved headroom, active commitments, and eligible capacity; fingerprint OS capabilities (cgroups v2 controllers, systemd, Docker, KVM/libvirt, PSI) rather than assuming uniform hosts.
3. **Kernel-enforced resource boundaries (from Linux kernel cgroups v2 & PSI):** Use cgroups v2 unified hierarchy (`cpu.max`, `cpu.weight`, `cpuset.cpus`, `memory.high`, `memory.max`, `memory.swap.max`, `memory.events`, `memory.oom.group`, `io.max`, `io.weight`, `pids.max`) and Pressure Stall Information (`/proc/pressure/{cpu,memory,io}`, cgroup `*.pressure`) as the authoritative OS enforcement and pressure layer.
4. **Systemd slice/scope integration with cgroupfs fallback (from systemd):** Place shared compute workloads under a dedicated slice (`servix-compute.slice`) using transient scopes/units or `Delegate=yes` where systemd is PID 1, avoiding conflicts with systemd's cgroup ownership while preserving non-systemd (OpenRC/container) compatibility via direct cgroupfs v2 when available.
5. **Container & VM isolation reuse (from Docker/Moby, containerd, libvirt):** Reuse Servix's existing Docker (`apps/host-agent/src/docker/*`) and KVM/libvirt (`apps/host-agent/src/vm/*`) infrastructure, binding Docker containers via `CgroupParent=servix-compute.slice` and hardening diagnostics (`--cap-drop=ALL`, `--read-only`, `--network=none`, `--pids-limit`, non-root user, no Docker socket mount).
6. **Logical vs. physical resource clarity (from Ray) & future backend evaluation (from Incus):** Maintain explicit separation between logical reservation ledger entries (PostgreSQL transactions) and physical OS enforcement; evaluate Incus (Apache 2.0) as an optional future backend without introducing it as a runtime dependency in Phase 3.

---

## 2. Project-by-Project Analysis

### 2.1 HTCondor (`htcondor/htcondor`)

- **License:** Apache License 2.0.
- **Documentation & Source Areas Inspected:**
  - `doc/admin-manual/ep-policy-configuration.rst` (Execution Point policy state machine & ClassAd attributes)
  - `src/condor_startd.V6/startd.cpp`, `slotelem.cpp`, `ResAttributes.cpp`, `ResMgr.cpp` (slot state machine, partitionable/dynamic slot splitting & merging, `EvalStart`, `EvalSuspend`, `EvalPreempt`, `EvalKill`)
  - `src/classad/` (expression evaluation for `START`, `SUSPEND`, `CONTINUE`, `PREEMPT`, `KILL`)
  - `src/condor_negotiator.V6/` (matchmaking against machine advertisements)
- **Relevant Mechanisms:**
  - **Machine Resource Advertisements:** Execution points periodically publish machine ClassAds describing hardware inventory, current load, state, and policy eligibility—never granting guarantees until claimed.
  - **Partitionable Slots (`p-slots`) & Dynamic Slots (`d-slots`):** A parent pool slot advertises available slices; when a claim arrives, a child dynamic slot carves out the requested CPU/memory/disk atomically and returns resources to the parent only after cleanup completes.
  - **Machine Owner Authority & Policy State Machine:** `START` (admission gate), `SUSPEND` (pause under transient pressure), `CONTINUE` (resume with hysteresis), `PREEMPT` (evict gracefully when owner demand rises), `KILL` (hard terminate after grace period), plus Backfill slots (`SLOT_TYPE_N_BACKFILL`) that yield immediately on resource conflict.
- **Selected Patterns for Servix:**
  - Owner-first autonomous protection loop on the destination host.
  - Explicit separation of `disabled` / `normal` / `restricted` / `throttling` / `critical` / `emergency_stop` / `recovering` states with hysteresis.
  - Atomic carving of capacity from destination-owned budget, with resources marked `reconciling` until process exit and cleanup are verified.
- **Rejected / Deferred:**
  - Full ClassAd expression language parser (overkill and opaque to panel admins; structured typed policies in PostgreSQL + Zod are safer and auditable).
  - Central collector/negotiator daemon (Phase 3 explicitly forbids distributed job scheduling).
- **Benefits & Limitations:** Battle-tested owner protection semantics; however, traditional `SIGSTOP` suspension does **not** release RSS memory, so Servix must distinguish CPU/IO throttling from memory reclamation (which requires termination).

---

### 2.2 HashiCorp Nomad (`hashicorp/nomad`)

- **License:** **Business Source License (BSL) v1.1** (since Nomad v1.6.1+; older versions MPL 2.0). **Strict policy:** Do NOT copy or vendor Nomad source code into Servix (AGPL-3.0-only). Use purely as an architectural reference.
- **Documentation & Source Areas Inspected:**
  - Client Configuration & Resource Specification (`job-specification/resources`)
  - `client/fingerprint/` (host hardware, OS, and driver capability discovery)
  - `client/proclib/cg2/` (cgroups v2 unified hierarchy controller management)
  - `client/allocrunner/` & `command/agent/allocator/` (allocation setup, reserved vs. allocatable accounting, teardown/cleanup lifecycle)
- **Relevant Mechanisms:**
  - **Fingerprinting:** Startup and periodic detection of CPU topology, memory, storage, devices, and available task drivers before advertising eligibility.
  - **Reserved vs. Allocatable Resources:** `Allocatable = Total - ReservedHostHeadroom`, keeping OS/production daemons outside the allocatable pool.
  - **Allocation Lifecycle & Cgroup Cleanup:** Explicit phases (`setup -> prepare -> run -> stop -> destroy`) ensuring cgroups and scratch directories are torn down before freeing accounting.
- **Selected Patterns for Servix:**
  - Host capability fingerprinting (`apps/host-agent/src/compute/capabilities/`) that fails closed on missing controllers.
  - Clear distinction in UI and API between `physicalCapacity`, `effectiveCapacity`, `reservedHeadroom`, `maxContribution`, `committed`, `pendingReservations`, and `eligibleCapacity`.
- **Rejected:**
  - Importing or translating Nomad Go code (license incompatibility with AGPL-3.0-only and unnecessary Go daemon dependency).
  - Raft/Serf cluster consensus (explicitly out of scope).

---

### 2.3 Linux Kernel — cgroups v2 & PSI (`torvalds/linux`)

- **License:** GPL-2.0 (kernel ABI consumed via standard Linux `/sys/fs/cgroup` and `/proc/pressure` userspace interfaces — no kernel code copied).
- **Documentation & Kernel Interfaces Inspected:**
  - `Documentation/admin-guide/cgroup-v2.rst` (unified hierarchy, no-internal-process rule, controller delegation via `cgroup.subtree_control`)
  - `Documentation/accounting/psi.rst` (Pressure Stall Information `some` and `full` `avg10`/`avg60`/`avg300` and `total`)
  - Live kernel inspection on host (`Linux 7.0.0-48-generic`, `/sys/fs/cgroup/cgroup.controllers`: `cpuset cpu io memory hugetlb pids rdma misc dmem`).
- **Relevant Mechanisms:**
  - **CPU:** `cpu.max` (`$MAX $PERIOD` in microseconds, e.g., `200000 100000` = 2000 millicores), `cpu.weight` (1..10000, default 100), `cpuset.cpus`, `cpu.stat` (`usage_usec`, `nr_throttled`, `throttled_usec`).
  - **Memory:** `memory.high` (soft throttling & direct reclaim trigger), `memory.max` (hard ceiling triggering cgroup OOM), `memory.swap.max` (`0` disables swap for shared workloads), `memory.oom.group` (`1` kills entire workload group atomically on OOM), `memory.current`, `memory.stat`, `memory.events` (`high`, `max`, `oom`, `oom_kill`).
  - **Disk I/O:** `io.max` (`$MAJ:$MIN rbps=... wbps=... riops=... wiops=...`), `io.weight`, `io.stat`. Requires resolving storage path -> underlying block device `major:minor` (handling stacked/partition devices via `/sys/dev/block` / `/proc/self/mountinfo`).
  - **Processes:** `pids.max` and `pids.current` preventing fork bombs (`-EAGAIN` at kernel boundary).
  - **PSI:** `/proc/pressure/{cpu,memory,io}` and per-cgroup `cpu.pressure`, `memory.pressure`, `io.pressure` detect latency stalls even when aggregate CPU% looks low.
- **Selected Patterns for Servix:**
  - Primary OS-level enforcement foundation across all shared workloads.
  - Read-back verification: every applied limit reads back the kernel cgroup file (`cpu.max`, `memory.max`, `memory.swap.max`, `pids.max`, `io.max`) and reports `enforced: true` only when verified.
- **Benefits & Limitations:**
  - Hard OS enforcement with minimal overhead.
  - Limitations: CPU quotas are bandwidth limits over a period (100ms default) and do not eliminate shared L3 cache or memory-bus contention; `io.max` controls bandwidth/IOPS, **not** filesystem space quotas; cgroups v1 and v2 are not equivalent (if cgroups v2 is absent, affected dimensions report unsupported and fail closed).

---

### 2.4 systemd (`systemd/systemd`)

- **License:** LGPL-2.1-or-later (invoked as system CLI/D-Bus/unit interface via `systemctl` / `systemd-run` when PID 1 is systemd).
- **Documentation & Source Areas Inspected:**
  - `man/systemd.resource-control.xml` (`CPUQuota`, `CPUWeight`, `AllowedCPUs`, `MemoryHigh`, `MemoryMax`, `MemorySwapMax`, `IOWeight`, `IOReadBandwidthMax`, `IOWriteBandwidthMax`, `TasksMax`, `Delegate`)
  - `src/core/cgroup.c` (how systemd owns the unified cgroup v2 hierarchy, `cgroup.subtree_control` propagation, and unit drop-ins)
- **Relevant Mechanisms:**
  - **Single-writer rule on cgroup v2:** On systemd hosts, writing directly to cgroups owned by systemd without a delegated unit or slice risks systemd overwriting settings on `daemon-reload` or unit state transitions.
  - **Dedicated Slice (`servix-compute.slice`) + Transient Scopes/Units (`systemd-run`):** Creating `servix-compute.slice` via systemd (with `CPUAccounting=yes`, `MemoryAccounting=yes`, `IOAccounting=yes`, `TasksAccounting=yes`) lets systemd manage parent aggregation cleanly, while per-workload scopes (`systemd-run --scope --slice=servix-compute.slice ...`) or delegated subtrees enforce per-workload limits and `systemctl set-property servix-compute.slice CPUQuota=...` adjusts aggregate budgets live without restarting running workloads!
- **Integration Alternatives Evaluated:**
  1. *Pure raw `/sys/fs/cgroup/servix-compute`:* Works on OpenRC/non-systemd, but on systemd hosts systemd may not recognize it as a managed slice and Docker's `systemd` cgroup driver (`--cgroup-parent=servix-compute.slice`) expects a valid systemd slice unit!
  2. *Hybrid systemd-first + cgroupfs v2 fallback (Adopted):* When `sd_booted()` (`/run/systemd/system`) is present, create/configure `servix-compute.slice` via systemd (`systemctl set-property` + transient unit drop-in or `systemd-run --slice=servix-compute.slice`) and also bind Docker containers with `CgroupParent=servix-compute.slice`. When systemd is absent (e.g., OpenRC or container test), fall back to direct cgroupfs v2 subtree `/sys/fs/cgroup/servix-compute` if controllers are writable; otherwise report enforcement unsupported and fail closed.
- **Benefits & Limitations:** Clean coexistence with systemd PID 1 and Docker's `systemd` cgroup driver; requires `systemctl` / `systemd-run` availability check at capability detection time.

---

### 2.5 Docker & containerd (`moby/moby`, `containerd/containerd`)

- **License:** Apache License 2.0.
- **Source Areas Inspected:**
  - `moby/daemon/oci_linux.go` (`CgroupParent`, `getCPUResources`, `getMemoryResources`, `PidsLimit`, `getBlkioThrottleDevices`)
  - `containerd/pkg/cri/` & OCI runtime spec (`specs.LinuxResources`)
  - Existing Servix Docker integration: `apps/host-agent/src/docker/containers.ts`, `create-options.ts`, `daemon-config.ts`, `stats.ts`.
- **Relevant Mechanisms:**
  - `HostConfig.CgroupParent` places containers under `servix-compute.slice` (when Docker uses `systemd` cgroup driver, verified on host via `docker info`: `systemd 2`) or `/servix-compute` (when `cgroupfs`).
  - `NanoCpus` / `CpuQuota` + `CpuPeriod`, `Memory`, `MemorySwap`, `PidsLimit`, `BlkioDeviceReadBps`, `BlkioDeviceWriteBps`, `CapDrop: ['ALL']`, `ReadonlyRootfs: true`, `NetworkMode: 'none'`, `User: '65534:65534'`.
- **Selected Patterns for Servix:**
  - Reuse Servix's host-agent Docker socket client for optional Docker-isolated diagnostic workloads, strictly prohibiting `Privileged`, host mounts, Docker socket mounts, and host networking.
- **Limitations:** Docker containers share the host kernel and are not an airtight boundary against hostile kernel exploits (reserved for trusted/bounded diagnostics in Phase 3; untrusted CI workloads in Phase 4 should prefer KVM/libvirt).

---

### 2.6 libvirt (`libvirt/libvirt`)

- **License:** LGPL-2.1-or-later.
- **Documentation & Source Areas Inspected:**
  - `docs/formatdomain.html` (`<cputune>`, `<memtune>`, `<blkiotune>`, `<vcpupin>`)
  - `src/conf/domain_conf.c`, `src/qemu/qemu_cgroup.c`, `src/util/vircgroup.c`
  - Existing Servix VM integration: `apps/host-agent/src/vm/domains.ts`, `domain-xml.ts`, `virsh.ts`, `resources.ts`.
- **Relevant Mechanisms:**
  - Hardware-virtualized QEMU/KVM isolation with `<cputune>` (`<quota>`, `<period>`, `<shares>`, `<vcpupin>`), `<memtune>` (`<hard_limit>`, `<soft_limit>`), `<blkiotune>` (`<device><read_bytes_sec>`), and virtual network isolation.
- **Selected Patterns for Servix:**
  - Capability detection (`/dev/kvm`, `virsh` / `libvirt-sock`) reports `kvm` / `libvirt` as available isolation metadata for Phase 4 disposable VM execution; Phase 3 diagnostics do not auto-spawn production VMs.

---

### 2.7 Ray (`ray-project/ray`)

- **License:** Apache License 2.0.
- **Documentation & Source Areas Inspected:**
  - `doc/source/ray-core/scheduling/resources.rst`
  - `src/ray/raylet/node_resource_manager.cc`, `src/ray/common/task/task_spec.cc`
- **Relevant Mechanisms:**
  - Logical resource maps (`CPU`, `GPU`, `memory`, custom resources) for admission control; `CUDA_VISIBLE_DEVICES` assignment for GPU isolation.
- **Selected Patterns & Key Distinction:**
  - Adopted normalized unit accounting in Servix's reservation ledger (`cpuMillicores`, `memoryBytes`, `storageBytes`).
  - Explicitly rejected Ray's soft/logical-only CPU model: in Servix, logical reservations **must** be backed by physical kernel enforcement (`cgroups v2`).

---

### 2.8 Incus (`lxc/incus`)

- **License:** Apache License 2.0.
- **Documentation & Source Areas Inspected:**
  - `linuxcontainers.org/incus/docs/main/` (instance limits `limits.cpu.allowance`, `limits.memory`, `limits.memory.swap`, storage volume quotas, LXCFS `/proc` virtualization, cluster placement).
- **Evaluation:**
  - Incus provides strong system-container and VM lifecycle management with cgroups v2 and storage volume quotas. However, Servix already ships native Docker and KVM/libvirt integrations and explicitly avoids requiring new host daemons (`incusd`).
  - **Decision:** Detect `incus` CLI/socket as an optional future runtime capability if present on a host, but do **not** install or require Incus in Phase 3.

---

## 3. Summary Decision Matrix

| Reference | License | Adopted Concepts | Rejected / Deferred |
|---|---|---|---|
| **HTCondor** | Apache 2.0 | Owner-first policies, p-slot/d-slot carving, state machine with hysteresis | ClassAd language, central negotiator |
| **Nomad** | BSL 1.1 | Fingerprinting pattern, reserved vs. allocatable math, allocation teardown order | Any Go code reuse (license/arch), Raft consensus |
| **Linux cgroups v2 + PSI** | GPL-2.0 (ABI) | Unified cgroup v2 controllers (`cpu`, `memory`, `io`, `pids`, `cpuset`) & PSI stalls | cgroups v1 parity claims |
| **systemd** | LGPL-2.1+ | `servix-compute.slice` + transient scopes + `systemctl set-property` + cgroupfs fallback | Direct uncoordinated writes into systemd-owned unit cgroups |
| **Docker / containerd** | Apache 2.0 | `CgroupParent`, resource limits, `--cap-drop=ALL`, `--network=none`, `--read-only` | Docker as sole isolation for hostile untrusted code |
| **libvirt** | LGPL-2.1+ | Capability detection & future VM isolation blueprint (`cputune`, `memtune`) | Auto-creating VMs during Phase 3 |
| **Ray** | Apache 2.0 | Normalized logical resource accounting | Logical-only enforcement without OS cgroups |
| **Incus** | Apache 2.0 | Optional future runtime capability detection | Installing/requiring `incusd` daemon |

---

## 4. Phase 4 Cooperative Execution & Scheduling Research Addendum

Before building **Servix Compute Phase 4** (General-Purpose Cooperative Distributed Execution & Automatic Scheduling), we performed deeper source-level analysis across six distributed execution and live-migration ecosystems:

### 4.1 HTCondor (`htcondor/htcondor`, Apache 2.0) — Matchmaking, Leases, Eviction & Shadows
- **Source & Docs Inspected:** `src/condor_schedd.V6/`, `src/condor_starter.V6.1/`, `src/condor_shadow.V6.1/`, `src/condor_startd.V6/`.
- **Core Mechanisms:**
  - `condor_schedd` queues submitted jobs locally (`Idle`), while execution endpoints (`condor_startd`) retain final authority to accept or reject claims regardless of stale advertisements.
  - **Claim Lease Heartbeats (`JobLeaseDuration`):** Submitters periodically renew claims. If connectivity drops past `JobLeaseDuration`, `condor_startd` evicts the starter independently, guaranteeing resources do not leak under partitions.
  - **Shadow/Starter Split & Outcome Uncertainty:** If the network fails while a remote job finishes or runs, outcomes are reconciled before re-submitting non-idempotent side-effecting jobs.
- **Servix Design Adopted:**
  - Destination-owned `ComputeReservation` leases with PostgreSQL `FOR UPDATE` locking + transactional ownership verification (`authorizeReservation`), plus local `maxDurationSec` timers in `host-agent` independent of API connectivity.
  - Explicit `outcome_unknown` / `reconciling` states so timed-out network RPCs never assume zero remote side effects.

### 4.2 Dask Distributed (`dask/distributed`, BSD-3-Clause) — Work Stealing, Occupancy & Transfer Cost
- **Source & Docs Inspected:** `distributed/stealing.py` (`WorkStealing`), `distributed/scheduler.py` (`TaskState`), `distributed/worker_state_machine.py`.
- **Core Mechanisms:**
  - **Worker Occupancy (`combined_occupancy`):** Estimates backlog duration divided by worker concurrency, distinguishing saturated nodes (`occupancy > threshold` with queued tasks) from idle nodes.
  - **Transactional Work Stealing Handshake:** Before stealing, the scheduler sends a steal probe to the overloaded owner. If the task is still **pending/queued** (not yet `executing`), ownership atomically transitions to the thief worker. If execution has already begun, the steal request is **refused** to avoid duplicate side effects.
  - **Profitability / Cost Multipliers:** Exponential cost multipliers prevent moving fast/tiny tasks whose network input-transfer cost exceeds local queue wait + execution time, relaxing multipliers only as backlog urgency grows.
- **Servix Design Adopted:**
  - Safe pending-task work stealing (`work_steal_eligible`) strictly restricted to unstarted `queued` / `scheduled` tasks claimed inside a PostgreSQL transaction (`UPDATE ... WHERE state IN ('queued','scheduling')` / `FOR UPDATE SKIP LOCKED`), forbidding preemption/steal races against already-started runs.
  - Transfer-vs-compute benefit estimator in the Cooperative Scheduler (`estimatedTransferMs` + `estimatedQueueWaitMs` vs `estimatedRemoteBenefitMs`).

### 4.3 Ray (`ray-project/ray`, Apache 2.0) — Task Dependencies, Lineage & Object Recovery
- **Source & Docs Inspected:** `src/ray/core_worker/task_manager.cc`, `src/ray/raylet/`, `src/ray/core_worker/object_recovery_manager.cc`.
- **Core Mechanisms:**
  - `TaskManager` tracks explicit input object dependencies (`ObjectRef`), retries, and deterministic lineage; `Raylet` requires input dependencies to be fetched locally into the object store before scheduling onto worker slots.
- **Servix Design Adopted & Boundaries:**
  - DAG acyclic dependency edges (`ComputeWorkloadDependency`) validated via topological DFS before queueing (rejecting cycles cleanly).
  - Input/output artifacts addressed by SHA-256 content hash (`<approvedRoot>/cache/sha256/<digest>`) staged read-only prior to container start.
  - **Rejected for non-pure workloads:** Automatic silent lineage re-execution across arbitrary external side effects; Servix requires `idempotent` / `restartable` / `stateless` capabilities before retrying automatically and quarantines `outcome_unknown` workloads with side effects unless reconciled.

### 4.4 HashiCorp Nomad (`hashicorp/nomad`, BSL 1.1) — Conceptual Reference Only
- **Source & Docs Inspected:** `command/agent/allocator/`, `client/allocrunner/`, task driver interfaces (`plugins/drivers`).
- **Conceptual Adoption (zero code copied due to BSL 1.1):** Modular `ComputeRuntimeDriver` lifecycle (`validate -> prepare -> start -> getStatus -> readLogs -> cancel -> terminate -> collectResults -> inspectResources -> cleanup -> reconcile`) paired with strict OS readback verification before declaring a workload running or resources released.

### 4.5 Docker/Moby & libvirt (`moby/moby`, `libvirt/libvirt`)
- Reused `host-agent` Docker socket & cgroup v2 integration (`DockerWorkloadDriver`) with pinned `@sha256:<digest>` images, `65534:65534` user namespace UID, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--read-only` rootfs, read-only input mounts, bounded `tmpfs` `/workspace/outputs` + `/workspace/tmp` quotas, and kernel cgroup readback (`cpu.max`, `memory.max`, `memory.swap.max`, `pids.max`).
- Kept KVM/libvirt modular driver slot ready (`kvm_libvirt` capability detection) while deferring automated untrusted VM guest image orchestration unless explicitly enabled with approved disk images.

### 4.6 Future Migration References: CRIU, Incus & Popcorn Linux
- **CRIU (`checkpoint-restore/criu`, GPL-2.0):** Enables process/container freeze-and-restore on **homogeneous kernels, ABIs, and ISAs**, but cannot checkpoint arbitrary `io_uring`, live hardware bindings, or differing kernel/CPU architectures cleanly.
- **Incus (`lxc/incus`, Apache 2.0):** Candidate optional system-container / VM runtime backend beyond Phase 4 without forcing an extra host daemon today.
- **Popcorn Linux (`popcornlinux.org` + H-Container / `CRIU-RTX`):** Compiler-assisted heterogeneous-ISA state transformation (`x86_64 <-> ARM64`) requiring custom toolchains and kernels—explicitly **out of scope** for Phase 4; Servix instead requires explicit `arch` matching (`node.arch === workload.requiredArch`) and architectural compatibility checks during candidate selection.

---

## 5. Phase 5 Intelligent Workload Splitting, Task Graphs & Service Replication Research Addendum

Before implementing **Servix Compute Phase 5** (Workload Adapters, Adaptive Partitioning, Whole-Workload Planning, DAG Stage Aggregation, Performance Profiling, and Controlled Stateless Service Replication & L7 Load Balancing), the following nine systems were evaluated for algorithms, operational trade-offs, and license compatibility:

### 5.1 Dask Distributed (`dask/distributed`, BSD-3-Clause)
- **Architectural Focus:** Dynamic task graphs, worker occupancy estimation, communication cost vs compute ratio (`tick` heuristics), work stealing (`distributed/stealing.py`), straggler handling, and bounded task sizing.
- **Adopted for Servix (`apps/api/src/modules/compute/planner/`):** Whole-workload completion modeling incorporating input transfer latency/bandwidth, remote queue wait, shared bottleneck multiplier, and `minPartitionDurationMs` / `maxTransferOverheadPct` bounds to avoid pathological tiny partitions.
- **Rejected:** Python pickle arbitrary code serialization across nodes (Servix uses declarative JSON adapter inputs and SHA-256 content-addressed inputs inside sandboxed Docker containers).

### 5.2 Ray (`ray-project/ray`, Apache 2.0)
- **Architectural Focus:** Distributed task dependency DAGs, object store locality, worker failure fencing, and dynamic execution plans.
- **Adopted for Servix:** Acyclic stage graphs (`prepare -> partition[0..n] -> aggregate -> validate`), critical-path analysis (`dag-engine.ts`), and attempt/claim fencing inside PostgreSQL before accepting partial outputs (`result-aggregator.ts`).
- **Rejected:** Treating logical placement tags as sufficient isolation or embedding a mandatory cluster-wide Plasma/GCS control plane.

### 5.3 Apache Spark (`apache/spark`, Apache 2.0)
- **Architectural Focus:** Coarse-grained input partitioning (`CoalescedRDDPartition`), speculative task execution (`spark.speculation`), stage retries, and deterministic output committer semantics.
- **Adopted for Servix:** Contiguous item/range/file/byte-range partitioning proportional to node effective capacity (`partition-engine.ts`), plus opt-in straggler detection & strict speculative guard (`profiler/performance-profiler.service.ts`: disabled by default via `speculativeExecutionEnabled: false`, permitted **only** when `idempotent && duplicateExecutionTolerant` and latency exceeds configurable percentile/multiplier threshold).
- **Rejected:** Mandatory JVM executor pools or automatic speculative duplication on workloads with unknown side effects.

### 5.4 HTCondor (`htcondor/htcondor`, Apache 2.0) & HashiCorp Nomad (`hashicorp/nomad`, BSL 1.1)
- **Architectural Focus:** Owner authority, preemption propagation, independent reservation leases, and modular task-driver contracts (Nomad studied strictly conceptually due to BSL 1.1).
- **Adopted for Servix:** Destination config/policy revision fencing, host-agent loopback-bound container replica deployment (`127.0.0.1:<hostPort>:<servicePort>`), and re-evaluation of unstarted partitions (`replanPendingPartitions`) without thrashing active running containers.

### 5.5 FFmpeg (`FFmpeg/FFmpeg`, LGPL-2.1+ / GPL)
- **Architectural Focus:** Safe keyframe/segment demuxing (`-f segment` / time-range timestamps) vs concatenation (`concat` demuxer requiring matching codec, sample rate, pixel format, timebase, and stream layout).
- **Adopted for Servix (`apps/api/src/modules/compute/adapters/media-processing.adapter.ts`):** Explicit container/PCM/FFmpeg segment metadata validation before merging (`media-processing.adapter.ts`), refusing incompatible codecs/parameters or timestamp overlaps instead of blindly concatenating raw byte ranges (`ffprobe` + `ffmpeg` deterministic verification when binary present, plus pure PCM lossless validation).

### 5.6 HAProxy (`haproxy/haproxy`, GPL-2.0 / LGPL-2.1 libraries), Traefik (`traefik/traefik`, MIT), Envoy (`envoyproxy/envoy`, Apache 2.0)
- **Architectural Focus:** Active health checks, weighted/least-latency traffic routing, outlier ejection, graceful connection draining, circuit breaking, and backpressure.
- **Adopted for Servix (`apps/api/src/modules/compute/services/`):**
  - Built-in lightweight Node/TypeScript L7 reverse proxy (`service-load-balancer.service.ts`) supporting `local_preferred`, `weighted_health`, and `lowest_latency` routing, active `/health` checks, circuit ejection on unhealthy replicas, local loopback forwarding (`127.0.0.1:<hostPort>`), and PeerAuth HTTP forwarding (`/api/v1/connect/peer/compute/services/forward`).
  - Exportable **HAProxy** configuration fragment generation (`haproxyConfigPreview`) on every `ComputeRoutingState` so operators can optionally delegate high-throughput edge traffic to native HAProxy without making HAProxy/Traefik/Envoy a mandatory runtime dependency.
