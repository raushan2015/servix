# Servix Compute — Security Architecture & Threat Model

Author: RAUSHAN KUMAR CHAUDHARY<br>
License: AGPL-3.0-only

---

## 1. Security Boundaries

1. **Destination Ownership:** Every Linux host owns its physical resources. Remote peers cannot self-authorize contribution, modify policies, or bypass destination cgroup limits.
2. **Separation from Phase 2 Remote Admin:** Existing Phase 2 `full_admin` peers and `ConnectPeer` records do **not** automatically gain `compute:*` scopes. Compute capabilities are opt-in per peer (`ComputePeerGrant` + explicit `compute:*` scopes). Note: an administrator who already holds full Phase 2 root administration (`terminal:access`, `services:manage`) on a server inherently possesses administrative control outside the Compute sandbox; Compute scopes allow delegating resource contribution/diagnostics without granting arbitrary root shell access.
3. **Unprivileged API vs. Privileged Host Agent:** `apps/api` runs unprivileged (`servix`) and communicates with `apps/host-agent` (`root`) solely over `/run/servix/host-agent.sock` using `HOST_AGENT_TOKEN` and strict allowlisted JSON endpoints.
4. **No Arbitrary Execution in Phase 3:** The diagnostic executor strictly runs predefined, bounded templates (`cpu_quota_verify`, `memory_limit_verify`, `disk_io_verify`, `pids_limit_verify`, etc.) with zero user-supplied shell commands, scripts, or container images.

---

## 2. Threat Matrix & Mitigations

| # | Threat Vector | Mitigation & Enforcement Point |
|---|---|---|
| 1 | **Unauthorized resource contribution** | Contribution defaults to `disabled`; enabling requires `compute:policy:manage` + `@RequireStepUp()`; `ComputeContributionPolicy.enabled` checked on destination before admission. |
| 2 | **Unauthorized reservations** | Destination checks `PeerAuthGuard` + peer `inboundPermissions` (`compute:reservations:read` / diagnostic scope) + `ComputePeerGrant.enabled` + per-peer caps. |
| 3 | **Forged capacity advertisements** | Signed & HMAC-authenticated peer responses (`PeerAuthGuard`) + AES-256-GCM sealing + pinned `installationId` + `fingerprint` verification. |
| 4 | **Peer impersonation** | Ed25519 signature + HMAC-SHA256 using `peerSecretSealed`; identity mismatch marks peer `auth_failed`. |
| 5 | **Reservation replay** | Single-use transport nonce (`PeerAuthGuard` Redis/memory) + PostgreSQL unique `(destinationInstallationId, requestingInstallationId, idempotencyKey)`. |
| 6 | **Double allocation / race condition** | PostgreSQL transaction with `SERIALIZABLE` / row-level lock (`FOR UPDATE`) on `ComputeContributionPolicy` before inserting/activating `ComputeReservation`. |
| 7 | **Lease abuse / zombie allocations** | Mandatory `expiresAt` ceiling; expired reservations with active workloads transition to `reconciling` and only release resources after verified OS cleanup. |
| 8 | **Resource accounting drift** | Reconciliation compares `ComputeAllocation` records with live cgroups/scopes/containers on startup and periodic ticks; never frees capacity for orphaned live processes. |
| 9 | **Resource limit bypass** | Limits applied to cgroup/systemd scope **before** diagnostic process starts; read-back verification required; fail closed if controller unavailable. |
| 10 | **Cgroup hierarchy manipulation** | Host-agent accepts no arbitrary cgroup paths from API/peers; only manages dedicated `servix-compute.slice` / `servix-compute` subtree with validated UUIDv7 allocation IDs. |
| 11 | **Privilege escalation** | Restricted host diagnostics run as unprivileged UID (`65534` / `nobody`) with stripped env; Docker diagnostics drop all capabilities (`--cap-drop=ALL`), disable privilege escalation (`no-new-privileges`), non-root user. |
| 12 | **Arbitrary diagnostic execution** | Enumerated `ComputeDiagnosticTemplate` Zod union; no arbitrary command, image, binary path, or script payload accepted. |
| 13 | **Unauthorized filesystem access** | Diagnostics bind only a newly created `0700` temp directory under an explicitly approved storage path; no production directories or `/etc`/`/var/lib/servix` mounted. |
| 14 | **Container escape / Docker socket abuse** | Never `--privileged`, never mounts `/var/run/docker.sock`, `--network=none`, `--read-only`. |
| 15 | **Wrong-server policy modification** | `ActiveServerProvider` / `ServerProvider` bind operations to target `peerId`; destructive/diagnostic ops require explicit destination `{ installationId, displayName }`; Compute overview vs per-node target clearly labeled. |
| 16 | **Stale authorization** | Revoking peer or disabling `ComputePeerGrant` takes effect immediately in PostgreSQL and terminates active remote diagnostic allocations for that peer. |
| 17 | **Cross-workspace data leakage** | `TENANT_DB` / `organizationId` scoping on all user-facing queries; `hostOwner` check enforced. |
| 18 | **Unauthorized emergency stop** | Local emergency stop requires `compute:emergency:stop`; remote emergency stop requires explicit `compute:emergency:stop` peer scope + `ComputePeerGrant` + delegated RBAC. |
| 19 | **Unsafe crash recovery** | Startup reconciliation cleans only Servix-labeled `servix-compute` scopes/containers/temp dirs; never touches unrelated production cgroups/processes; capacity remains blocked until reconciliation succeeds. |
| 20 | **Unbounded resource consumption** | Hard runtime ceiling (`maxDurationSec`), `pids.max`, `memory.max`, `memory.swap.max=0`, `cpu.max`, `io.max`, and autonomous local protection engine. |

---

## 3. Phase 4 Cooperative Execution Threat Model

| # | Threat Vector | Mitigation & Enforcement Point |
|---|---|---|
| 21 | **Cross-peer reservation hijacking** | `authorizeReservation` locks `compute_reservation` (`FOR UPDATE`) and rejects any peer whose `ctx.peer.peerInstallationId !== row.requestingInstallationId` (`403 RESERVATION_OWNERSHIP_DENIED`). |
| 22 | **Release/reconciliation false-positive cleanup** | `terminateAllocation` & `startupReconcile` require explicit structured host-agent proof (`terminated && remainingPids === 0 && cgroupRemoved && workspaceRemoved && containerRemoved`). Unreachable host-agents keep allocations/reservations in `reconciling`. |
| 23 | **Mutable / unpinned container supply chain** | `DockerWorkloadDriver.validate` enforces immutable `repository@sha256:<64-hex>` references, `--pull=never` after explicit verification, and blocks bare `:latest` / mutable tags. |
| 24 | **Container privilege / Docker-socket escape** | Rejects `--privileged`, host bind mounts, `/var/run/docker.sock` mounts, `networkAccess: 'host'`, root UIDs (`--user=65534:65534`), capabilities (`--cap-drop=ALL`), and writable rootfs (`--read-only`). |
| 25 | **Artifact path traversal & symlink escape** | `safeRelativePath` rejects `..`, control chars, absolute/Windows paths; `tarEntries` rejects non-regular/symlink entries; output collector opens with `O_RDONLY \| O_NOFOLLOW`, validates `nlink === 1` and canonical `realpath`, and enforces workspace storage budgets via kernel `tmpfs` mounts. |
| 26 | **Unbound / arbitrary host shell execution** | Restricted host executor stays locked to enumerated `ComputeDiagnosticTemplate` values; general workloads run strictly inside isolated Docker (or future KVM/libvirt) sandboxes with bounded args. |
| 27 | **Phase 2 `full_admin` / Phase 3 `diagnostics:run` privilege creep** | Phase 4 introduces separate workload/scheduling scopes (`compute:workloads:submit`, `compute:workloads:execute`, `compute:workloads:read`, `compute:workloads:cancel`, `compute:artifacts:transfer`, `compute:scheduler:manage`, `compute:assistance:request`, `compute:assistance:monitor`) omitted from `CONNECT_FULL_ADMIN_SCOPES` and distinct from `compute:diagnostics:run`. |
| 28 | **Scheduling loop / workload amplification** | Incoming remote workload attempts reject forwarding (`hopCount >= 1`), per-peer concurrent quotas cap blast radius, and cooldown windows throttle re-dispatch. |
| 29 | **Secret exfiltration in logs / DB / artifacts** | Secrets live in sealed transport payloads, never persisted plaintext in logs, redacted from `readLogs` output (`[redacted]`), and excluded from cross-tenant queries via `TENANT_DB` + `organizationId`. |
| 30 | **Network partition split-brain & duplicate side effects** | Attempt-level fencing (`attemptNumber` + `executionAttemptId`), lease expiration enforced locally by destination `host-agent`, `outcome_unknown` state for non-idempotent timed-out workloads until reconciled. |

---

## 4. Phase 4.1 Hardening Threat Model

| # | Threat Vector | Mitigation & Enforcement Point |
|---|---|---|
| 31 | **Accidental resource exposure on install/restart** | `resourceSharingEnabled` defaults to `false` in `ComputeSchedulerConfig`, persists across restarts, overrides all incoming/outgoing sharing, and blocks remote capacity/reservations when disabled. |
| 32 | **Unsafe default retry/offload of stateful workloads** | Conservative workload defaults (`local_only`, `maxRetries: 0`, `workStealEligible: false`, `sideEffects: 'unknown'`, `dataLocality: 'strict_local'`); blocks automatic retry on `outcome_unknown` without `duplicateExecutionTolerant`. |
| 33 | **Peer identity spoofing during pull work stealing** | `handlePeerStealRequest` binds strictly to `ctx.peer.peerInstallationId` (rejects mismatched `requestingInstallationId` with `403 PEER_IDENTITY_MISMATCH`) and validates `dependencies`, `requiredArch`, and `allowedDestinations` atomically. |
| 34 | **Unbounded image pulls / unapproved registries** | `DockerImagePreparer` defaults `allowImagePull: false`, validates immutable `@sha256` digests, restricts registries & patterns to destination policy allowlists, deduplicates pulls, and bounds cache disk usage. |
| 35 | **Orphaned workloads if destination API/DB crashes** | Host-agent persists `leaseExpiresAt`, `hardDeadlineAt`, and `leaseSeq` in workload markers, enforces monotonic lease renewals, and runs autonomous `enforceExpiredLeases()` inside `ComputeProtectionEngine.evaluateOnce()`. |
| 36 | **Replay or zombie completion from fenced attempts** | Re-submitting terminal/active workloads to peers returns `409 WORKLOAD_ALREADY_EXECUTED`; `finalizeSuccess` runs `FOR UPDATE`, verifies `!att.fenced && wl.activeAttemptId === attemptId`, and ignores stale results. |
| 37 | **Artifact transfer exhaustion / cache poisoning** | Chunked CAS streaming checks exact SHA-256 before promoting partial uploads (`O_NOFOLLOW`, path traversal rejection, `maxArtifactCacheBytes` LRU pruning, `maxPeerTransferBps` pacing). |

---

## 5. Phase 5 Splitting, Adapters, Planning & Service Replication Threat Model

| # | Threat Vector | Mitigation & Enforcement Point |
|---|---|---|
| 38 | **False-positive partitionability inference on arbitrary workloads** | `ComputeCapabilityAnalyzer` + `ComputeWorkloadPlan` forbid splitting unknown/unregistered operations; unknown workloads default strictly to `compatible: false` and `local_only` (`capabilities: ['local_only', ...]`). |
| 39 | **Partial output corruption / duplicate partition aggregation** | Every partial output is hashed (`SHA-256`) and validated via `aggregatePartitionResults()` (`claimVersion`, `activeAttemptId` fencing, contiguous full coverage check `verifyPartitionCoverage()`, and adapter `verifyResult()`). |
| 40 | **Accidental speculative duplication of side-effecting jobs** | `speculativeExecutionEnabled` defaults to `false` across all installations; even when enabled, `detectStragglers()` only marks a task `eligible: true` if `idempotent && duplicateExecutionTolerant && sideEffects === 'none'`. |
| 41 | **Cross-node config revision / stale sharing bypass** | Master switch (`resourceSharingEnabled`), Phase 5 sub-switches (`partitioningEnabled`, `serviceReplicationEnabled`, `serviceLoadBalancingEnabled`), and local `configRevision` fences are re-validated before reservation, transfer, peer submission, host-agent `prepare`, container `start`, and replica start (`403 RESOURCE_SHARING_DISABLED` / `409 SHARING_REVISION_STALE`). |
| 42 | **Stateful database auto-replication / split-brain data loss** | `ComputeServiceReplicationService.registerService()` rejects any service where `stateOwnership !== 'shared_stateless'` with `400 STATEFUL_SERVICE_REJECTED`. |
| 43 | **Public exposure of replicated container ports** | `DockerWorkloadDriver` validates `servicePort` (`80..65535`) & `bindHostPort` (`1024..65535`) and publishes ports **strictly on loopback (`127.0.0.1:<hostPort>:<servicePort>`)**; external peer requests traverse `PeerAuthGuard` (`/api/v1/connect/peer/compute/services/forward`) with `compute:services:route` scope instead of opening host firewall ports. |
| 44 | **Stealing without network-aware profitability check** | `handlePeerStealRequest()` runs `scheduler.selectDestination({ trigger: 'work_steal', targetInstallationId: authenticatedPeerInstallId })` before atomic claim; unverified/stale network links (`unknown` / `estimated`) or slow transfers are declined when local execution is feasible. |

---

## 6. Final Phase Security Controls (Ingress, KVM/libvirt, GPU & Migration)

| # | Threat Vector | Mitigation & Enforcement Point |
|---|---|---|
| 45 | **HTTP L7 Ingress SSRF / Header Smuggling / Cross-Tenant Proxy** | `ComputeServiceLoadBalancerService` routes strictly to registered healthy loopback (`127.0.0.1`) local replicas or authenticated PeerAuth destinations (`compute:services:route`), strips arbitrary request headers outside `ALLOWED_FORWARD_HEADERS` (`content-type`, `accept`, `x-request-id`, `x-correlation-id`, `user-agent`), and caps ingress payloads (`MAX_INGRESS_BODY_BYTES = 2 MiB`). |
| 46 | **Unsafe Workload Relocation / Incomplete Migration Strategies** | `ComputeWorkloadMigrationService` requires explicit `resourceSharingEnabled && migrationEnabled` (both OFF by default), `compute:migrations:manage` RBAC, verified destination headroom, and allows only `restart_relocation` (`SUPPORTED_COMPUTE_MIGRATION_STRATEGIES`); destination execution/reservation is positively verified before cancelling or releasing the source, source is preserved on failure, and `checkpoint_relocation`, `stopped_container_relocation`, and `kvm_vm_migration` fail closed. |
| 47 | **KVM/libvirt Guest Escape & Disk Leakage** | `KvmWorkloadDriver` allows only whitelisted guest spec fields (`allowedKvmKeys`), copies COW backing overlays and raw workspace transfer images under root-owned `/var/lib/libvirt/servix-kvm-work` with bounded budgets, enforces hard runtime + lease watchdogs, and requires `virsh destroy` + disk removal before verification passes. |
| 48 | **Unauthorized / Unvalidated GPU Exposure & VRAM Pooling** | GPU execution and cross-node VRAM pooling remain disabled fail-closed: `apps/host-agent` marks GPU entries `runtimeSupported: false` / `adminEligible: false` (`gpu_runtime_attachment_unvalidated`), and `UpdateComputePolicyCommand`, `CreateComputeReservationCommand`, `workload-validator`, `scheduler-engine`, and Web UI reject `gpuEnabled: true`, `gpuCount > 0`, and `gpuMemoryBytes > 0` (`400 GPU_EXECUTION_UNSUPPORTED`). |
