# Servix Connect — Phase 2: Remote Administration & Server Management Architecture

Author: Raushan  
License: Apache 2.0  
Protocol version: `2.0` (backward-compatible with `1.0`)

---

## 1. Phase 1 Audit & Architectural Findings

### 1.1 Verified Phase 1 Foundation
Inspecting the repository (`apps/api`, `apps/web`, `apps/mobile`, `apps/host-agent`, `packages/*`) confirms the following Phase 1 capabilities are implemented and tested:
- **Installation Identity (`ConnectIdentity`)**: UUIDv7 `installationId`, Ed25519 signing keys, X25519 key-exchange keys, SHA-256 fingerprint, `SecretBox`-encrypted private keys, host boot/machine binding clone detection, identity rotation, and identity reset.
- **Discovery & Network Safety**: On-demand mDNS (`_servix._tcp.local.`), manual IP/hostname/URL probe with Ed25519 challenge-response, SSRF/DNS-rebinding guard (`peer-network-guard.ts`) blocking loopback, metadata IPs, IPv6-mapped IPv4 (`::ffff:7f00:1`, NAT64), and HTTP redirects.
- **Pairing & Mutual Authentication**: Mandatory expected-fingerprint verification, E2EE pairing bootstrap (Better Auth credentials or out-of-band pairing code), persistent incoming/outgoing `ConnectRequest` with atomic DB transaction on acceptance, coordinated cancellation, immediate local revocation with secret erasure, and crash-safe two-phase peer credential rotation.
- **Transport Auth (`PeerAuthGuard`)**: Ed25519 signature + HMAC-SHA256 + 60s timestamp window + 120s Redis/memory replay nonce + per-frame AES-256-GCM transport sealing (`sealPeerMessage` / `openPeerMessage`).
- **Frontend Server Context & Isolation**: Per-tab `sessionStorage` active server selector on Web (`ActiveServerProvider`) and scoped `ServerProvider` on Mobile (`scopedServerId`), explicit error/offline banners without silent fallback to local data, server-scoped chart history keys, and `RemoteRouteGate` / `RemoteScreenGate` blocking unsupported routes.

### 1.2 Phase 1 Limitations Resolved by Phase 2
1. **Read-Only Scope Limit**: Phase 1 supports 5 read-only scopes (`monitoring:read`, `systems:read`, `docker:summary`, `vms:summary`, `services:read`) and 13 hardcoded queries.
2. **No Permission Upgrade Flow**: Peers cannot request expanded capabilities (`custom` or `full_admin`) after initial pairing, and step-up approval + immediate session termination on downgrade were not present.
3. **No Destination Principal Delegation**: Phase 1 `ExecuteLocal` runs read-only queries using `identity.organizationId` only; it does not bind an explicit destination `User`/`Member` principal (`delegatedUserId`) required by `HostActions.run`, `AuditWriter`, destination RBAC, `Member.areas`, and `StepUpService`.
4. **No Remote Write Operation Dispatch or Operation Ledger**: No allowlisted `operationId` registry, no Zod validation per operation, no `ConnectOperation` execution/idempotency tracking, and no destructive target confirmation dialog.
5. **No Streaming / WebSocket Support**: Phase 1 `PeerClientService` uses 4MB buffered JSON over HTTP; interactive terminals, container shells, VNC VM consoles, and multi-GB file uploads/downloads cannot stream.
6. **Partial Frontend Routing Coverage**: Non-dashboard features either disable mutations (`docker`, `vms`, `services`) or unmount via `RemoteRouteGate` / `RemoteScreenGate`.
7. **Unscoped Cache Keys in Web Domains**: Several domain query hooks on Web (images, volumes, networks, stacks, VM details, etc.) use unscoped keys without `qk.scoped(activeId, ...)` and invalidate without server scope.

---

## 2. Capability Inventory & Classification Matrix

Every Servix module across the 670 existing API endpoints (`apps/api/src/modules`) has been classified:

| Feature / Area | Category | Local App vs Server | Remote Read | Remote Admin | Remote Stream | Required Peer Scope(s) | Destructive / Step-Up | Notes & Limitations |
|---|---|---|---|---|---|---|---|---|
| **Auth / Onboarding / Panel / Me / API Keys / Notifications / Feedback** | Local application / account | Local-only | N/A | N/A | None | N/A | Local session only | Never routed to remote peer; always acts on user's local panel/account. |
| **Servix Connect** (`/settings/servix-connect`) | Local peer management | Local install + peer ops | N/A | N/A | None | `connect:*` | Reset/Revoke: Step-up | Always operates locally even when a remote server is selected. |
| **Panel Settings** (`/settings/*` except Automation) | Workspace / panel config | Local panel | N/A | N/A | None | N/A | Step-up on member/security writes | Workspace profile, panel members, SMTP, panel DB copies stay local to each installation. |
| **Dashboard & Systems** (`/server`, `/systems`) | Server read + Systems ops | Server-scoped | Yes | `refresh`, `systems:operate` | None | `monitoring:read`, `systems:read`, `services:manage` | Servix service restart may briefly drop connection | Sanitized activity & alert payloads. |
| **Docker** (`/server/docker`) | Read + Write + Interactive Shell + Long-running | Server-scoped | Yes (`docker:summary`, `docker:read`) | Yes (`docker:manage`) | Container shell WS (`docker:console`) | `docker:read`, `docker:manage`, `docker:console` | Container/volume/network/image remove & prune, engine restart, container shell/exec: Step-up + Confirm | Resource IDs scoped to `peerId` in cache & UI. |
| **Virtual Machines** (`/server/vms`) | Read + Write + Privileged + VNC Console + Long-running | Server-scoped | Yes (`vms:summary`, `vms:read`) | Yes (`vms:manage`) | VNC binary WS + PNG screen (`vms:console`) | `vms:read`, `vms:manage`, `vms:console` | Delete VM, force-off, disk delete, snapshot delete, ISO download: Step-up + Confirm | VM login creds require `vms:console` + Step-up. |
| **File Manager** (`/server/files`) | Read + Write + Privileged + Streaming Upload/Download | Server-scoped | Yes (`files:read`, `files:download`) | Yes (`files:write`, `files:upload`, `files:delete`) | Streaming HTTP download & upload (`HostAgent` pipe) | `files:read`, `files:download`, `files:upload`, `files:write`, `files:delete` | Sensitive files (`.env`, `.key`, `.pem`), overwrite upload, delete, restore, host exec: Step-up + Confirm | Public share links created on destination point to destination host; host exec requires `terminal:access` or disabled by read-only peers. |
| **Storage, Backup, RAID, Btrfs, LVM, ZFS, SMB** (`/server/storage`, `/server/backup/*`, `/server/smb`) | Read + High-risk Destructive | Server-scoped | Yes (`storage:read`, `smb:read`) | Yes (`storage:manage`, `smb:manage`) | None | `storage:read`, `storage:manage`, `smb:read`, `smb:manage` | Format, wipe, delete partition, LUKS erase/create, ZFS/RAID destroy, snapshot destroy: Step-up + Strict Confirm | Destination host-agent enforces mount prefix & device protections. |
| **System Services** (`/server/settings/services`) | Read + Write + Privileged | Server-scoped | Yes (`services:read`) | Yes (`services:manage`) | None (chunked log polling) | `services:read`, `services:manage` | Stop/disable/delete service, daemon-reload: Step-up + Confirm | Restarting `servix*` flagged `expectedDisconnect: true`. |
| **Terminal** (`/server/settings/terminal`, `/ai-agents/terminal`) | Interactive Shell + Session Management | Server-scoped | `terminal:access` (sessions/history) | Yes (`terminal:access`) | Bidirectional TTY WS + AES-GCM peer frame encryption | `terminal:access` | Destructive tmux kill confirmed; root shell strictly excluded from read-only peers | Always bound to fixed `peerId` at socket open; server switcher never retargets open shells. |
| **Network, DNS, Firewall, Security, SSH** (`/server/settings/network`, `dns`, `security`, `remote-access`, `certificates`) | Read + Disconnect-risk Write | Server-scoped | Yes (`network:read`, `security:manage`) | Yes (`network:manage`, `security:manage`) | None | `network:read`, `network:manage`, `security:manage` | Interface down, firewall rules/reset, SSH disable/config: Connectivity Warning + Confirm + Staged Rollback | Staged network/firewall changes use existing host-agent auto-rollback timer before confirm. |
| **Packages, Boot & Kernel, System Info & Power, Time, Logs, Diagnostics, Config Files, UPS, Advanced, Processes, Accounts** | Mixed Read + System Admin + Power | Server-scoped | Config/read scopes | Granular scopes | None | `packages:manage`, `accounts:manage`, `system:config`, `system:power` | Reboot, shutdown, kernel remove, user delete, `/etc` restore: Step-up + Confirm | Reboot/shutdown flagged `expectedDisconnect: true`; displays Restarting/Offline state and never auto-retries. |
| **Automation & Scheduled Jobs** (`/settings/automation`, `/server/automations/*`, `/server/settings/jobs`) | Read + Author + Execute | Server-scoped | Yes (`automation:read`) | Yes (`automation:manage`, `automation:run`) | Chunked log polling | `automation:read`, `automation:manage`, `automation:run` | Run/delete/secrets/privileged: Step-up + Confirm | Automation executes only on the server owning it (destination execution history & crontab); UI persists target binding. |
| **AI Chat, AI Agents & Skills** (`/chat`, `/ai-agents`, `/skills`) | Remote CLI Agent Runtime & Chat Execution | Server-scoped | Via `ai:chat`, `ai:agents` | Yes (`ai:chat`, `ai:agents`) | Chunked streaming poll / Agent login WS | `ai:chat`, `ai:agents` | Command approval enforced by destination `ChatPolicy` (`ask_changes`) + agent remove Step-up | Conversations stay stored on destination DB and CLIs execute on destination host agent. API keys & files never cross servers. |

---

## 3. Remote Access Levels & Granular Scopes

### 3.1 Access Levels (`ConnectAccessLevel`)
- `read_only`: Read-only monitoring & inspection across granted read scopes (`monitoring:read`, `systems:read`, `docker:summary`, `docker:read`, `vms:summary`, `vms:read`, `services:read`, `files:read`, `files:download`, `storage:read`, `smb:read`, `network:read`, `automation:read`). Note: existing Phase 1 `1.0` peers remain strictly on their Phase 1 scope list (`monitoring:read`, `systems:read`, `docker:summary`, `vms:summary`, `services:read`) until explicitly upgraded.
- `custom`: Individually selected granular scopes from the permission catalog.
- `full_admin`: All Phase 2 scopes. Still strictly subject to destination `ConnectPeer.delegatedUserId` role/areas, step-up authentication, and destructive confirmation.

### 3.2 Granular Scope Catalog
- **Monitoring & Systems**: `monitoring:read`, `systems:read`
- **Docker**: `docker:summary`, `docker:read`, `docker:manage`, `docker:console`
- **Virtual Machines**: `vms:summary`, `vms:read`, `vms:manage`, `vms:console`
- **Files**: `files:read`, `files:download`, `files:upload`, `files:write`, `files:delete`
- **Terminal**: `terminal:access`
- **Services**: `services:read`, `services:manage`
- **Storage & SMB**: `storage:read`, `storage:manage`, `smb:read`, `smb:manage`
- **Network & Security**: `network:read`, `network:manage`, `security:manage`
- **System, Packages & Accounts**: `packages:manage`, `accounts:manage`, `system:config`, `system:power`
- **Automation**: `automation:read`, `automation:manage`, `automation:run`
- **AI**: `ai:chat`, `ai:agents`

Each direction is configured independently (`inboundPermissions` on Server B controls what Server A may do on Server B; `outboundPermissions` mirrors what Server B granted Server A).

---

## 4. Permission Upgrade & Reduction Workflow

1. **Request (`POST /api/v1/connect/peers/:id/permission-requests`)**:
   - Initiated on Server A by a user with `connect:request` (and peer access).
   - Creates `ConnectPermissionRequest` (`direction: 'outgoing'`, `status: 'pending_approval'`) and delivers signed request to Server B (`POST /api/v1/connect/peer/permission-requests`).
2. **Notification & Review on Server B**:
   - Server B creates `incoming` `ConnectPermissionRequest`, emits `connect.permission_requested` notification + audit record.
   - Authorized administrator (`connect:approve` + **Step-Up Authentication** `@RequireStepUp()`) reviews requested access level & scopes and selects:
     - **Decision**: `approve` (full requested scopes), `partial` (admin-selected subset of requested scopes), or `reject`.
     - **Delegated Account (`delegatedUserId`)**: Explicit active member of Server B's `hostOwner` organization under whose RBAC role & `areas` remote operations will execute.
3. **Propagation & Synchronization**:
   - Server B atomically updates `ConnectPermissionRequest`, `ConnectPeer.inboundPermissions`, and `ConnectPeer.delegatedUserId` in a Prisma transaction, then pushes signed result to Server A (`POST /api/v1/connect/peer/permission-requests/result`) with NAT poll fallback (`POST /api/v1/connect/peer/permission-requests/:id/poll`).
4. **Immediate Reduction & Revocation**:
   - Reducing scopes via `PATCH /connect/peers/:id` takes effect immediately in Server B's PostgreSQL, terminates any live remote WebSockets or file streams requiring removed scopes, invalidates issued stream tickets for removed scopes, pushes instant sync (`POST /connect/peer/permissions-sync`) to Server A, and emits an audit event.

---

## 5. Remote User Identity & Destination Authorization

Every remote administrative call (`POST /connect/peers/:id/operations/:operationId`, streaming tickets, or file transfers) enforces a 10-step chain:

1. **Origin User Auth**: `AuthGuard` authenticates the logged-in local user (Better Auth session cookie, mobile Bearer token, or full-access API key; read-only keys cannot mutate or use `terminal:access`/`:manage`).
2. **Origin Peer Access Check**: Local user must hold `hostOwner === true`, role permission matching `spec.localPermission` + `spec.localArea`, AND either `connect:view_remote` role permission or explicit `ConnectPeerGrant` row for `peerId`.
3. **Origin Peer & Protocol Check**: Peer must be `trustStatus === 'trusted'`, `peer.protocolVersion` compatible (`>= spec.minProtocolVersion`), and `peer.outboundPermissions` must contain `spec.scope`.
4. **Origin Step-Up & Destructive Confirmation**: If `spec.stepUp` is true (or sensitive file / privileged automation), Origin checks live `StepUpService.until(sessionId)` and issues a short-lived cryptographic `stepUpProof` inside the sealed peer payload. If `spec.destructive` is true, Origin requires explicit confirmation matching destination `installationId` and `displayName`.
5. **Machine Authentication (`PeerAuthGuard`)**: Destination verifies Ed25519 signature, HMAC-SHA256 using `peerSecretSealed`, timestamp skew (<= 60s), single-use replay nonce, and decrypts the AES-256-GCM frame (`openPeerMessage`) bound to `${peerInstallationId}:${targetInstallationId}:${timestamp}:${path}`.
6. **Destination Operation Allowlist**: Destination looks up `spec = REMOTE_OPERATIONS[operationId]`. Unknown IDs and raw paths are rejected (`400 OPERATION_NOT_SUPPORTED`).
7. **Destination Scope Check**: `ctx.peer.inboundPermissions` must include `spec.scope`.
8. **Delegated Principal Resolution**: For Phase 2 write/stream/admin operations, `ctx.peer.delegatedUserId` must be configured and refer to an active `Member` of Destination's `hostOwner` organization. Local privileges on Origin never elevate privileges on Destination.
9. **Destination RBAC, Area & Step-Up Enforcement**: Destination independently checks `can(delegatedMember.role, spec.localPermission, { hostOwner: true })`, `opens(delegatedMember.role, delegatedMember.areas, spec.localArea)`, and validates `stepUpProof` freshness (<= 10 min) inside `RequestContextStore.run(delegatedContext, ...)`.
10. **Execution & Dual-Side Audit**: Destination invokes the existing NestJS controller method in-process (passing all Zod validation pipes and `HostActions.run` -> Host Agent Unix socket) and writes `ConnectOperation` + `AuditLog` attributing both `delegatedUserId` and `originActor` (`userId`, `email`, `name`, `originInstallationId`, `correlationId`).

---

## 6. Operation Registry, Idempotency & Failure Handling

- **Registry Location**: `packages/types/src/connect-operations.ts` (shared typed registry across API, Web, and Mobile).
- **Operation Ledger (`ConnectOperation`)**: Persisted on Origin (`role: 'origin'`) and Destination (`role: 'destination'`) for non-read operations, recording `operationUuid`, `status` (`accepted` | `running` | `completed` | `failed` | `cancelled` | `unknown`), `targetResource`, `correlationId`, and bounded result/error.
- **Ambiguous Failures & Expected Disconnects**: Non-idempotent operations are never automatically re-sent on timeout/disconnect. If `expectedDisconnect` is set (`system.shutdown`, `boot.reboot`, `services.action` on Servix, `network.*`), a mid-flight disconnect transitions status cleanly without triggering retry loops; otherwise UI/API can query `GET /connect/peers/:id/operations/:opId/status` (`POST /connect/peer/operations/:opId/status`) to reconcile outcome once reachable.

---

## 7. Streaming & File Transfer Protocol

- **WebSocket Relay**:
  - Client connects to Origin (`GET/UPGRADE /api/v1/connect/peers/:id/ws?ticket=...`) with a one-time `originTicket` issued by `POST /api/v1/connect/peers/:id/stream-ticket`.
  - Origin opens peer WebSocket to Destination (`/api/v1/connect/peer/stream/ws`) authenticated by `PeerAuthGuard` headers + `x-servix-stream-token`.
  - Every frame across the peer link is encrypted/authenticated using a per-session AES-256-GCM key derived via `HKDF-SHA256(peerSecret, sessionId + streamToken, 'servix-connect-stream-v2')` so keystrokes and VNC frames stay confidential even over local HTTP.
  - Concurrent stream cap (16/peer), idle timeout (15 min), backpressure pause/resume (`bufferedAmount` thresholds), and immediate termination (`PeerStreamRegistry.terminateByPeer`) upon peer revocation or scope reduction.
- **File Transfers (`files:download` / `files:upload` / `vm.screenshot`)**:
  - Origin streams directly to/from Destination peer file endpoints (`/connect/peer/files/download`, `/connect/peer/files/upload`, `/connect/peer/vms/screenshot`) using AES-256-GCM 64KB chunk stream encryption over the HTTP pipe (`stream-cipher`), piping straight to/from Destination's `HostAgentClient` Unix socket with zero full-file buffering. Direct browser binary file uploads/downloads in AI Chat (`PUT /chats/:id/attachments` and `GET /chats/:id/attachments/:attachmentId`) are intentionally disabled on remote peers (existing remote host files can still be attached via `POST /chats/:id/attachments/from-server`).

---

## 8. Implementation Checklist & Milestones

- [x] **Milestone 1 — Audit and design**: Codebase audit, capability matrix, permission model, delegation spec, operation registry spec, threat model, and plan (`docs/SERVIX-CONNECT-PHASE2.md`).
- [x] **Milestone 2 — Permission management**: Schema migrations (`ConnectPermissionRequest`, `ConnectOperation`, `ConnectPeer.delegatedUserId`, `ConnectPeer.accessLevel`), granular scopes in `@servix/permissions` & `@servix/types`, permission upgrade requests, partial/full/reject approval with step-up, immediate downgrade/revocation, Web & Mobile UI, and authorization tests.
- [x] **Milestone 3 — Remote write infrastructure**: Remote operation registry, in-process controller dispatcher, `ConnectOperation` ledger & idempotency, origin/destination operation execution, audit logging, step-up proof, and server-aware routing + destructive safety confirmation in Web & Mobile.
- [x] **Milestone 4 — Docker and system services**: Full remote Docker read/write management, System Services management, container/service scope isolation, Web & Mobile parity, and e2e reliability tests.
- [x] **Milestone 5 — Remote streaming**: Reusable peer WebSocket relay, session binding, remote host terminal, remote container shells, live logs, revocation termination, backpressure tests, Web & Mobile parity.
- [x] **Milestone 6 — Virtual machines and files**: Full remote VM lifecycle/disks/NICs/snapshots/ISOs + VNC VM consoles + screenshots + streaming file manager uploads/downloads/edits/shares, Web & Mobile parity, path traversal/sensitive file tests.
- [x] **Milestone 7 — Advanced server administration**: Remote Storage (drives, mounts, SMART, swap, network drives, encrypted, NFS, SMB, RAID/Btrfs/LVM/ZFS/backup), Network, Firewall, Security, SSH, DNS, Time, Packages, Boot/Kernel, Users/Groups, Processes, System Info & Power, Config Files, Logs, Diagnostics, UPS, Advanced, Destructive safeguards, Web & Mobile parity.
- [x] **Milestone 8 — Automation and AI**: Remote Automation & Scheduled Jobs (target-bound execution & logs), Remote AI Chat (isolated per-server conversations, command risk approval), Remote AI Agents & Skills, Web & Mobile parity.
- [x] **Milestone 9 — Security, testing and optimization**: Threat verification, permission/isolation/reliability/security test suites, full regression (`lint`, `typecheck`, `host-agent`, `mobile`, `api unit + e2e`, `build`), resource benchmarks, final docs (`docs/SERVIX-CONNECT.md`, `docs/SERVIX-CONNECT-PHASE2.md`), and `./lang-sync.sh` check.

---

## 9. Threat Model & Security Verification

| Threat Vector | Control Implemented | Enforcement Point |
|---|---|---|
| **Arbitrary API forwarding / open proxy** | Explicit 589-op allowlist (`REMOTE_OPERATIONS`); raw paths/methods rejected (`400 OPERATION_NOT_SUPPORTED`) | `HandlePeerOperationCommand`, `RemoteOperationRegistry` |
| **Forged origin user headers / confused deputy** | Server-side session/Bearer user resolution + `delegatedUserId` principal binding on Destination | `DispatchRemoteOperationCommand`, `DestinationDelegationService` |
| **Local admin privilege escalation to remote** | Origin role never elevates Destination access; `ConnectPeer.inboundPermissions` + Destination `can(role, localPermission)` + `areas` enforced independently | `DestinationDelegationService`, `HandlePeerOperationCommand` |
| **Unapproved write access on Phase 1 peers** | Phase 1 peers (`protocolVersion < '2.0'`) locked to Phase 1 read-only scopes; upgrades require explicit admin step-up approval (`POST /connect/permission-requests/:id/decide`) | `DecidePermissionRequestCommand`, `RemoteRouteGate`, `RemoteScreenGate` |
| **Destructive wrong-server execution** | Operations with `destructive` or `expectedDisconnect` require exact destination `{ installationId, displayName, targetResource }` confirmation | `RemoteConfirmPrompt`, `RemoteConfirmSheet`, `DispatchRemoteOperationCommand`, `HandlePeerOperationCommand` |
| **Stale WebSocket / stream after revocation or downgrade** | `PeerStreamRegistryService.terminateByPeer()` synchronously closes affected WebSockets and file streams on revoke, downgrade, or `delegatedUserId` change | `RevokePeerCommand`, `HandlePeerRevokeCommand`, `UpdatePeerCommand`, `DecidePermissionRequestCommand` |
| **Replay / man-in-the-middle over HTTP** | Ed25519 + HMAC-SHA256 + 60s clock window + 120s nonce dedup + AES-256-GCM transport & HKDF stream framing | `PeerAuthGuard`, `connect-crypto.ts`, `stream-cipher.ts` |
| **SSRF / DNS rebinding / metadata probing** | `assertSafePeerAddress()` rejects loopback (outside `test`), cloud metadata IPs, IPv6-mapped IPv4 (`::ffff:7f00:1`), embedded credentials, internal DB/Redis ports, and redirects | `peer-network-guard.ts` |
| **Cross-server frontend cache leakage** | Web `qk.scoped(activeId, ...)` & Mobile `qk(scopeId)` prefix every query/mutation; non-chart queries drop stale `keepPreviousData`; server switch cancels/resets view state (`key={activeId}` / `scopeId`) | `ActiveServerProvider`, `ServerProvider`, `useServerApi`, `useMobileServerApi` |
| **Duplicate non-idempotent execution on timeout** | `ConnectOperation` ledger tracks `operationUuid` on Origin & Destination; blocks concurrent duplicates (`OPERATION_IN_PROGRESS`) and failed non-idempotent retries (`NON_IDEMPOTENT_RETRY_BLOCKED`) | `DispatchRemoteOperationCommand`, `HandlePeerOperationCommand` |

---

## 10. Unsupported / Intentionally Disabled Capabilities

- **Direct browser binary uploads & inline downloads in Remote AI Chat** (`PUT /chats/:id/attachments` and `GET /chats/:id/attachments/:attachmentId`): disabled in Web and Mobile UIs when a remote peer is selected so image `<img>` / `<a>` tags cannot hit the local panel URL by mistake. Remote host files can still be attached via `POST /chats/:id/attachments/from-server` (`files:read` + `ai:chat`).
- **Open Web UI shortcut (`server.address`) in Mobile Automations**: hidden when viewing a connected peer so tapping external web editor links never opens the origin panel URL for a remote peer.
- **Cross-subnet / VLAN / Internet multicast discovery**: mDNS (`_servix._tcp.local.`) operates on local broadcast domains only; routed VLANs/VPNs use manual IP/hostname/URL onboarding + Ed25519 challenge verification.
- **Locale file auto-translation (`./lang-sync.sh`)**: Phase 2 English keys use `t(...)` / `tk(...)`, while non-English JSON updates remain gated on a valid `GOOGLE_TRANSLATE_API_KEY` (currently rejected by Google Translate preflight).

---

## 11. Measured Resource & Performance Overhead

Measured on the local Servix runtime (`Node v24.22.2`, `bench-connect.mts`) and live `servix-api` process:

- **In-Process Operation Allowlist (`matchRemoteOperation`, 589 ops)**: **6.61 µs** per 3-route lookup (~**2.2 µs/lookup**, 151,294 batches/s).
- **Encrypted Peer Control Frame (`sealPeerMessage` + `openPeerMessage`, AES-256-GCM + AAD)**: **+72 bytes** wire wrapper overhead, **73.09 µs** per seal+open pair (13,682 pairs/s).
- **Encrypted Binary Stream Chunk (`sealStreamFrame` + `openStreamFrame`, 64 KB AES-256-GCM)**: **+35 bytes** per 64 KB chunk (7-byte AAD header + 12-byte IV + 16-byte tag), **175.49 µs** per encrypt+decrypt round-trip (**356.1 MB/s** duplex crypto throughput on one core).
- **Idle Daemon Overhead**: Uses existing NestJS API process (observed live `servix-api` RSS ~**234 MB**, ~**0.5% CPU** across uptime; no extra database, broker, or sidecar). `PeerHealthService` uses a single `.unref()` timer (`TICK_MS = 10s`), per-peer minimum `heartbeatIntervalSec >= 10s`, and exponential reconnect backoff (`30s` -> `15m` max with jitter).
- **Active Stream Resource Limits**: Hard cap of **16 concurrent WebSocket/file streams per peer**, 15-minute idle timeout, and bounded backpressure pause/resume (`bufferedAmount` thresholds).

---

## 12. Upgrade, Troubleshooting & Rollback Procedures

### 12.1 Upgrade (Phase 1 -> Phase 2)
1. Apply Prisma migrations (`ConnectPermissionRequest`, `ConnectOperation`, `ConnectPeer.delegatedUserId`, `ConnectPeer.accessLevel`, `ConnectIdentity.protocolVersion = '2.0'`).
2. Rebuild `@servix/types`, `@servix/api`, `@servix/web`, `@servix/worker`, and restart services. Existing Phase 1 peers remain `read_only` until an administrator explicitly requests and approves a permission upgrade.

### 12.2 Troubleshooting
- **`PEER_SCOPE_DENIED` (403)**: Peer exists and is trusted, but Destination has not granted the required scope (`docker:manage`, `files:write`, `automation:run`, etc.). Request an upgrade in **Settings › Servix Connect**.
- **`DELEGATED_USER_REQUIRED` (403)**: Peer upgraded before assigning a `delegatedUserId`. Edit the peer on Destination to bind an active `hostOwner` member.
- **`STEP_UP_REQUIRED` (403)**: Sensitive operation requires recent password/passkey verification (`<= 10 min`). Complete the step-up prompt.
- **`CONFIRMATION_REQUIRED` (400)**: Destructive or disconnect-risk operation invoked without matching destination `{ installationId, displayName, targetResource }`.
- **`EXPECTED_PEER_DISCONNECT` (503)**: Triggered during remote reboot, shutdown, network reconfiguration, or Servix service restart. Do not retry automatically; wait for `PeerHealthService` heartbeat recovery and check `/connect/peers/:id/operations/:opId` if needed.

### 12.3 Rollback
1. **Live emergency disable (zero downtime)**: Revoke or downgrade any remote peer in **Settings › Servix Connect** (`PATCH /connect/peers/:id` or `POST /connect/peers/:id/revoke`), immediately tearing down active remote streams and reverting remote users to read-only or untrusted.
2. **Version rollback**: Deploy the Phase 1 commit/image; all Phase 1 tables and read-only endpoints remain backward-compatible, and existing local standalone installations continue uninterrupted.

### 12.4 Future Extension Points (Phase 3 Readiness)
- `ConnectIdentity` + `ConnectPeer` capability advertisements, `REMOTE_OPERATIONS` typed registry, and `ConnectOperation` execution tracking provide the authenticated transport, inventory, and job-tracking foundation for future workload scheduling, runner registration, and production-load gating without replacing the pairing or RBAC layers.
