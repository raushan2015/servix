# Servix Connect Architecture & Operations

Author: RAUSHAN KUMAR CHAUDHARY<br>
License: AGPL-3.0-only  
Protocol version: `1.0` (Phase 1 discovery & read-only foundation; see [`SERVIX-CONNECT-PHASE2.md`](./SERVIX-CONNECT-PHASE2.md) for protocol `2.0` remote administration, permission upgrades, WebSocket streaming, benchmarks, and rollback procedures)

Servix Connect provides peer-to-peer multi-server discovery, cryptographic trust establishment, and read-only remote monitoring across independent self-hosted Servix installations—without requiring a central controller or cloud relay.

## 1. Installation Identity & Cryptography

Each Servix installation generates and persists its own identity (`ConnectIdentity`):

- **Installation ID**: UUIDv7 generated once per installation (independent of IP address, hostname, MAC address, or user emails).
- **Ed25519 Signing Keypair**: Signs identity verification challenges (`/api/v1/connect/peer/challenge`), pairing requests, handshake callbacks, and poll requests.
- **X25519 Key-Exchange Keypair**: Used with Ephemeral ECDH + `HKDF-SHA256` + `AES-256-GCM` (`v1.<iv>.<tag>.<ct>`) to confidentially encrypt pairing bootstrap payloads (Better Auth admin credentials or short-lived pairing codes) even when a local installation runs over HTTP.
- **Fingerprint**: Uppercase colon-separated `SHA-256` digest of the DER-encoded Ed25519 `SPKI` public key.
- **Protected Key Storage**: Private keys and shared peer secrets are encrypted at rest via `SecretBox` (`packages/database/src/stored-secret.ts`) before persisting to PostgreSQL and are never returned in API responses, OpenAPI docs, or logs.

## 2. Clone Detection, Identity Recovery, Rotation & Reset

### Cloned VMs / Restored Backups
Because cloned VMs and restored snapshots would initially share the same `installationId` and keys:
- `ConnectIdentityService` records a host boot/installation marker digest and flags `cloneDetected = true` if a conflicting identity is detected.
- If two servers ever claim the same `installationId` with mismatched keys or boot markers, administrators see a clone warning in **Settings › Servix Connect › Identity & Settings**.
- Running **Reset Installation Identity** (`POST /api/v1/connect/identity/reset`, requires step-up authentication) generates a fresh `installationId`, new Ed25519/X25519 keypairs, and revokes any stale pre-clone peer trust records so the cloned node becomes a cleanly isolated installation.

### Key Rotation
- **Installation Key Rotation** (`POST /api/v1/connect/identity/rotate`, step-up protected): generates new Ed25519 and X25519 keypairs while keeping `installationId` stable. Connected peers should re-verify or re-establish trust if strict pinning detects a key change.
- **Peer Credential Rotation** (`POST /api/v1/connect/peers/:id/rotate-credentials`, step-up protected): negotiates a new 256-bit shared peer secret (`peerSecret`) over the currently authenticated channel (`POST /api/v1/connect/peer/rotate`) before atomically committing the update on both peers.

### Immediate Local Revocation
- **Revoke Peer** (`POST /api/v1/connect/peers/:id/revoke`, step-up protected) immediately sets `trustStatus = 'revoked'` in the local PostgreSQL database and clears stored shared secrets, even if the remote peer is currently offline. Best-effort notification is sent to the peer, and all future inbound/outbound calls for that peer fail closed.

## 3. Discovery & Network Safety

- **Local Discovery (mDNS / DNS-SD)**: Announces `_servix._tcp.local.` with minimal non-sensitive TXT metadata (`id`, `name`, `proto`, `v`, `fp`) when `discoveryEnabled = true`. Scanning happens on demand when an administrator clicks **Discover Servers**, rather than continuously flooding the LAN.
- **SSRF & DNS Rebinding Protection** (`peer-network-guard.ts`): Blocks cloud metadata endpoints (`169.254.169.254`, `metadata.google.internal`, `100.100.100.200`, `fd00:ec2::254`), link-local/multicast/unspecified ranges, embedded URL credentials, non-HTTP(S) schemes, internal DB/Redis ports (`5432`, `5441`, `6379`, `6390`, `6391`), and loopback in non-test environments, while pinning resolved IP addresses and blocking redirects.

## 4. Bidirectional Handshake & Read-Only Proxy

1. **Probe** (`POST /connect/probe` -> `GET /connect/peer/info` + `POST /connect/peer/challenge`): Verifies reachability, protocol compatibility (`1.0`), and Ed25519 signature ownership.
2. **Pair** (`POST /connect/requests` -> `POST /connect/peer/pair`): Encrypts either remote administrator Better Auth credentials (supporting email/password + optional 2FA) or an out-of-band pairing code to the peer's X25519 public key. The remote server creates an ephemeral Better Auth session solely to verify `owner`/`admin` role on its `hostOwner` organization and immediately deletes the session.
3. **Approve / Reject**: The target server notifies administrators (`connect.request_received`). Acceptance grants explicit read-only scopes (default `monitoring:read`, `systems:read`) and triggers `POST /connect/peer/handshake/accept` + `/handshake/confirm` (with a NAT fallback via requester-signed `POST /connect/peer/requests/:id/poll`).
4. **Remote Capabilities** (`GET /connect/peers/:id/remote?capability=...` -> `POST /connect/peer/capability`): Allowlisted read-only monitoring queries only (`server.overview`, `server.history`, `server.activity`, `server.docker.summary`, `server.docker.containers`, `server.vms.summary`, `server.vms.list`, `server.services.overview`, `systems.overview`, `systems.services`, `systems.resources`, `systems.events`, `systems.alerts`). Both local RBAC (`connect:view_remote`) and peer-granted scopes are independently enforced; host-agent UNIX sockets are never exposed over the network.
