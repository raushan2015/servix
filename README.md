<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
<p align="center">
  <img src="apps/web/public/images/brand/app-icon-512.png" alt="SERVIX by TECHSHAN" width="96" height="96" />
</p>

<h1 align="center">SERVIX by TECHSHAN</h1>

<p align="center">
  Self-hosted Linux server management panel &amp; mobile app with multi-server Connect, opt-in cooperative Compute, and a built-in AI server assistant.<br />
  Manage containers, virtual machines, storage, files, networking, security, peer servers, and distributed workloads from your browser, phone, or Telegram — your data stays on your own machine.
</p>

<p align="center">
  <strong><a href="https://github.com/raushan2015/servix">github.com/raushan2015/servix</a></strong> · Free &amp; Open Source (AGPL-3.0-only) · Self-Hosted
</p>

```bash
curl -fsSL https://raw.githubusercontent.com/raushan2015/servix/main/install.sh | sudo sh
```

<p align="center">
  <a href="https://www.buymeacoffee.com/raushan2015" target="_blank">
    <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" />
  </a>
</p>

---

## Screenshots

<table>
  <tr>
    <td><img src="docs/images/dashboard.png" alt="Servix Server Dashboard" /></td>
    <td><img src="docs/images/systems.png" alt="Servix Systems &amp; AI Topology" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Server Dashboard &amp; Live Metrics</strong></td>
    <td align="center"><strong>Systems &amp; AI Topology</strong></td>
  </tr>
  <tr>
    <td><img src="docs/images/terminal.png" alt="Servix Interactive Terminal" /></td>
    <td><img src="docs/images/login.png" alt="Servix Sign-In" /></td>
  </tr>
  <tr>
    <td align="center"><strong>Browser Terminal &amp; Quick Commands</strong></td>
    <td align="center"><strong>Authentication &amp; Passkeys</strong></td>
  </tr>
</table>

---

## What It Does

### Server Management (Web & Mobile)

Almost everything you would otherwise do over SSH, backed by live host telemetry and direct system controls.

| Area | Capabilities |
|---|---|
| **Dashboard & Live Metrics** | Real-time CPU, memory, load, temperatures, fans, storage health, network throughput, service status, and recent server activity on one screen. |
| **Docker** | Manage containers, Compose stacks, images, volumes, networks, and registries. Attach GPUs (Intel, AMD, NVIDIA), host devices, and privileges; view live logs and open an interactive container shell. |
| **Virtual Machines (KVM)** | Create and manage KVM/libvirt virtual machines with an in-browser noVNC console, snapshots, virtual disks, and networks. Unattended installs for Ubuntu, Debian, Fedora, Rocky Linux 9, openSUSE Leap 15.6, and Alpine come up ready to sign in. |
| **Files & SMB Shares** | Browse, search, upload, download, and edit files (CodeMirror editor, versioned deletes, chmod/chown/symlink, archive/extract), create expiring & revocable public download links, and manage Samba (SMB/CIFS) shares, users, and active client connections. |
| **Storage & Disks** | Inspect drives, SMART health & self-tests, partitions, mounts, pools, LUKS encryption, swap, benchmarks, NAS/network mounts, and NFS exports. |
| **Terminal** | Interactive root shell (`node-pty` / xterm.js on web, mobile-friendly shortcut bar, command history, snippets, and Tab completion). |
| **Automation** | Reusable scripts, cron schedules, and live execution history. |
| **Server Settings (23 sections)** | System, Network (interfaces, routes, DNS, Tailscale, WireGuard, Wi-Fi), Security (UFW firewall, Fail2ban, AppArmor/SELinux), Remote Access (SSH/SFTP keys & sessions), Services (`systemd`), Processes, Packages & Updates, Scheduled Jobs, Logs, Monitoring & Alerts (rules & channels), Diagnostics, Backup & Recovery, Boot & Kernel (GRUB), Certificates (TLS), Configuration Files, DNS & Host Resolution, Time Synchronization (NTP), UPS, Users & Groups, Server Tools, and Advanced (`sysctl`, THP, page cache). |

### Multi-Server Management (**Servix Connect**)

Pair multiple independent Servix Linux servers into a single federated view without a mandatory central controller or shared database:

- **Encrypted Peer Transport:** Persistent installation identities with Ed25519 + HMAC-SHA256 request signing and AES-256-GCM transport sealing over direct LAN/VPN/HTTPS links.
- **Granular Delegated Permissions & Step-Up:** Per-peer allowlisted scopes, delegated operator mappings, and global server selector across web and mobile.
- **Remote Operations:** Monitor remote telemetry and manage Docker containers, KVM VMs, interactive terminals, encrypted file transfers, system settings, cron automations, AI Chat, and AI Agents across trusted peers with operation tracking.

### Cooperative Resource Sharing (**Servix Compute**)

[GitHub builds](docs/GITHUB-BUILDS.md) lets the server owner select trusted projects from Compute Overview on web or mobile. Servix prepares a disposable machine for each matching job and adjusts resource use as your apps get busy.

Optional, administrator-controlled distributed execution so connected Linux servers can safely assist one another when demand spikes:

- **Disabled by Default & Local Ownership:** Every installation starts with `resourceSharingEnabled` and all sub-controls `OFF`. Production protection runs autonomously inside `apps/host-agent` to throttle shared budgets, reclaim capacity, or trigger an immediate emergency stop even if the control plane is unreachable.
- **OS-Level Enforcement & Sandboxing:** Enforces Linux `cgroups v2` (`cpu.max`, `memory.max`, `memory.swap.max`, `io.max`, `pids.max`) and `systemd` slices (`servix-compute.slice`) across isolated `docker` (pinned digests) and disposable `kvm_libvirt` QEMU/KVM micro-VMs.
- **Network-Aware Scheduling & Workload Splitting:** Evaluates live peer RTT, throughput, and cached dependencies via SHA-256 chunked artifact streaming before push offloading, work stealing, or partitioning compatible jobs across 5 built-in adapters (`dataset_processing`, `image_processing`, `media_processing` FFmpeg, `scientific_processing`, `file_processing`).
- **Stateless Service Replication & Supported Migration:** Replicates explicitly stateless HTTP services with authenticated L7 ingress routing (`/api/v1/compute/services/:id/ingress`) and supports destination-verified `restart_relocation` migration. Unimplemented live CRIU / VM migrations and GPU compute / VRAM pooling remain disabled fail-closed.

### AI on Your Server

Runs directly on your machine using the AI agent subscriptions you already pay for.

- **AI Chat:** Describe what you want in plain language (*"stop all running containers"*, *"why is the disk full?"*, *"check failing services"*) and the assistant executes commands through a single guarded `run_command` tool and reports back. Every command and exit code is shown; commands that modify the server wait for your approval unless Sandbox Mode is enabled.
- **Telegram Bot:** Connect your own Telegram bot to inspect and manage your server right from chat.
- **AI Agents:** One-click install, update, version check, and sign-in for **Claude Code**, **Codex**, **Antigravity**, **Gemini CLI**, **Copilot CLI**, **Pi**, and **Hermes Agent**. Signed-in agents automatically power AI Chat. **Orca** is also installable as its own service for running agents side by side from desktop or phone.
- **Skills:** Curated skills library installed on the server and shared across all your AI agents.

### Mobile App (iOS, Android & Mobile Web)

`apps/mobile` is a full Expo (SDK 58 / React Native) companion app built for managing one or more Servix servers from anywhere:

- Connects directly to any Servix panel URL (LAN, Tailscale, WireGuard, or HTTPS domain) with isolated per-server credentials stored in SecureStore/Keychain.
- Full feature parity across Dashboard, Terminal, File Manager, Storage, Docker, Virtual Machines, SMB Shares, Automation, **Systems (Servix Connect)**, **Compute**, AI Chat, AI Agents, Skills, Notifications, Panel Settings, and all Server Settings pages.
- Biometric / device passcode App Lock, offline query caching, and push/in-app notifications.

### Security, Accounts & Localization

- **Authentication:** Email/password, TOTP two-factor authentication, Passkeys (WebAuthn), and optional SSO (Google, Microsoft, GitHub) via Better Auth.
- **Step-Up Verification:** High-risk and destructive operations require password confirmation, valid for a **3-hour** grace window per session.
- **Roles & Audit Trail:** Owner/Administrator (full control), Operator (view + container/VM actions), and Viewer (read-only), with per-area access controls and panel audit logs.
- **11 Languages (Web & Mobile):** Shared localization across both the web panel and the mobile app (with automatic RTL layout for Arabic).

### Supported Languages (11)

| Code | Language | Native Name | Text Direction |
|---|---|---|---|
| `en` | English *(source)* | English | LTR |
| `ar` | Arabic | العربية | RTL |
| `zh` | Chinese (Simplified) | 中文 | LTR |
| `hi` | Hindi | हिन्दी | LTR |
| `ja` | Japanese | 日本語 | LTR |
| `ko` | Korean | 한국어 | LTR |
| `my` | Burmese (Myanmar) | မြန်မာ | LTR |
| `ne` | Nepali | नेपाली | LTR |
| `ru` | Russian | Русский | LTR |
| `si` | Sinhala | සිංහල | LTR |
| `vi` | Vietnamese | Tiếng Việt | LTR |

> **Switching & Syncing:** Change languages from the sign-in screen or **Profile › Preferences** (persisted via cookie on web and device/profile preference on mobile). Contributors adding UI text via `t('...')` or `tk('...')` can update all dictionaries in `apps/web/src/locales/` by running `./lang-sync.sh`.

---

## Install on a Linux Server

One command as `root`. Downloads the signed release bundle from [GitHub Releases](https://github.com/raushan2015/servix/releases) (or builds from source automatically if no prebuilt bundle fits), sets up the services, and prints your panel URL:

```bash
curl -fsSL https://raw.githubusercontent.com/raushan2015/servix/main/install.sh | sudo sh
```

To pass installer options (e.g. custom port, domain, or building directly from source):

```bash
curl -fsSL https://raw.githubusercontent.com/raushan2015/servix/main/install.sh | sudo sh -s -- --port 8080
```

**Requirements:** 64-bit x86_64 (Intel/AMD) Linux server with `systemd` or OpenRC, glibc 2.34+ (Ubuntu 22.04+, Debian 12+, Fedora, Rocky Linux 9, Arch, openSUSE Leap 15.6), and root access. ARM and Alpine host installs are not supported yet.

**What the installer sets up:**
- Application files in `/opt/servix`, configuration in `/etc/servix/servix.env`, data and backups in `/var/lib/servix`.
- Dedicated PostgreSQL and Redis instances (installed from your distro's packages if missing; any existing PostgreSQL server is left untouched).
- Six system services (`servix-postgres`, `servix-redis`, `servix-agent`, `servix-api`, `servix-worker`, `servix-web`, plus `servix-proxy` when HTTPS is enabled) with the web panel listening on port `3210` — no Docker required to run Servix.

### First Steps

1. Open the URL printed by the installer (for example `http://your-server:3210`).
2. Create the initial owner account.
3. Add team members under **Settings › Users & Roles** (Administrator, Operator, or Viewer with per-area permissions).
4. Open **My Server › Settings › Server Tools** to install or enable optional host integrations (Docker, KVM/libvirt, Samba, SMART tools, etc.).

---

## Managing an Installation (`servix` CLI)

```bash
servix status                          # service health, installed version, and panel URL
sudo servix start | stop | restart     # control all Servix services
sudo servix logs [service] [-f]        # tail logs (web, api, worker, agent, postgres, redis, proxy)
sudo servix update [--force]           # update to the latest release (rolls back automatically if startup fails)
sudo servix url <address>              # set the public panel URL (e.g. https://panel.example.com)
sudo servix port <number>              # change the panel HTTP port
sudo servix https <domain>             # enable automatic HTTPS with a free certificate (or --self-signed / off)
sudo servix reset-password <email>     # reset a user's password (add --two-factor-off if 2FA device is lost)
sudo servix backup                     # snapshot the panel database to /var/lib/servix/backups
sudo servix restore [file]             # restore the database from a backup copy
servix version                         # print installed version
sudo servix uninstall                  # remove Servix (--keep / --purge / --yes)
```

Uninstalling removes Servix services and installer-added packages while asking separately whether to keep or purge Servix's own data. Your containers, virtual machines, SMB shares, and server files are never touched.

---

## Architecture & Monorepo Layout

Servix is a TypeScript monorepo managed with **pnpm** and **Turborepo** (Node.js 24+).

```text
servix/
├── apps/
│   ├── web/            # Next.js 16 + React 19 + Tailwind CSS 4 web panel (port 3210)
│   ├── api/            # NestJS 12 REST API (/api/v1), Better Auth (/api/auth), WebSockets & OpenAPI (port 3221)
│   ├── host-agent/     # Privileged host daemon over a local Unix socket (hardware, OS, PTY, Docker, KVM, storage)
│   ├── worker/         # BullMQ background jobs (email notifications, scheduled retention & maintenance)
│   └── mobile/         # Expo SDK 58 / React Native 0.88 mobile & mobile-web app (iOS, Android, Web)
├── packages/
│   ├── ai/             # AI CLI agent definitions, provider metadata, and chat runtime helpers
│   ├── api-client/     # OpenAPI-generated TypeScript API client shared with mobile
│   ├── auth/           # Shared Better Auth configuration & session helpers
│   ├── config/         # Shared TypeScript & lint configs
│   ├── database/       # Prisma schema, migrations, and PostgreSQL client
│   ├── events/         # Typed internal domain event definitions
│   ├── permissions/    # RBAC role & per-area permission matrices
│   ├── skills/         # Bundled & installable AI agent skills catalog
│   ├── types/          # Shared domain DTOs and interfaces across all apps
│   ├── ui/             # Shared web UI components & brand mark
│   └── validation/     # Shared Zod request/form schemas
└── infrastructure/
    ├── docker/         # Local development Docker Compose stack
    └── native/         # Production Linux installer, systemd/OpenRC setup, and `servix` CLI
```

---

## Local Development

**Prerequisites:** Node.js `>=24`, `pnpm@12.6.0`, and Docker (for the local Postgres/Redis/dev stack).

```bash
# Install workspace dependencies
pnpm install

# Start the full local dev stack with live reload (Web :3210, API :3221)
pnpm dev:up
pnpm dev:logs          # follow container logs
pnpm dev:down          # stop containers

# Database helpers
pnpm db:generate       # regenerate Prisma client
pnpm db:migrate        # run Prisma migrations
pnpm db:seed           # seed local development data

# Mobile app (Expo / React Native)
pnpm --filter @servix/mobile start       # Metro dev server
pnpm --filter @servix/mobile test        # Jest unit & component tests

# Quality checks
pnpm typecheck         # TypeScript checks across all workspaces (incl. API OpenAPI check)
pnpm lint              # oxlint across the monorepo
pnpm test              # run test suites
```

---

## Documentation

- [Servix Connect Specification](docs/SERVIX-CONNECT.md) & [Phase 2](docs/SERVIX-CONNECT-PHASE2.md)
- [Servix Compute Architecture](docs/SERVIX-COMPUTE.md) · [Final Acceptance & Operations Runbook](docs/SERVIX-COMPUTE-FINAL.md) · [Security Threat Model](docs/SERVIX-COMPUTE-SECURITY.md)
- [Backend Architecture](docs/BACKEND-ARCHITECTURE.md)

---

## Contributing

Community contributions are welcome! Whether you want to report a bug, suggest an improvement, improve translations, or submit a pull request, please read [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

---

## License & Privacy

Servix is free and open-source software licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-only)** — see [LICENSE](LICENSE).

- Every feature is unlocked with no trial limits, license keys, or subscriptions.
- **Privacy:** Your server data, files, credentials, account names, and AI conversations stay on your own server. The panel only checks GitHub Releases metadata when checking for Servix updates.

---

## Support

If you find Servix useful, consider supporting development:

<p>
  <a href="https://www.buymeacoffee.com/raushan2015" target="_blank">
    <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60" />
  </a>
</p>

[support@techshan.app](mailto:support@techshan.app) · [Terms](https://techshan.app/terms) · [Privacy](https://techshan.app/privacy)

© 2026 Raushan Kumar Chaudhary (TECHSHAN). Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0-only).
