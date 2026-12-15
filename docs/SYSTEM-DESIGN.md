<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# SERVIX by TECHSHAN — System Design

What Servix is, what it is made of and who may do what. The backend in detail:
[BACKEND-ARCHITECTURE.md](BACKEND-ARCHITECTURE.md). How code is laid out: [CONVENTIONS.md](CONVENTIONS.md).
What is done and what is open: [ROADMAP.md](ROADMAP.md). The phone apps: [MOBILE-SYSTEM-DESIGN.md](MOBILE-SYSTEM-DESIGN.md).

Last rewritten: 2026-10-12, for the product as it runs. **The product is the reference**: there are no mockups,
and a feature that is not in the product was left out or removed on purpose. The AI office of earlier versions
(agents, AI CEO, goals, tasks, projects, AI providers, integrations) is gone since 2026-10-12; the tag
`ai-office-final` keeps its last commit. It is not to be brought back.

---

## 1. What it is

A control panel for one Linux server, installed on that server and opened in a browser. One person installs it
and becomes the server's owner; the owner adds the other people and says what each may open.

It runs natively — no Docker needed — as system services (systemd or OpenRC) on Debian, Ubuntu, Fedora, the
RHEL family, openSUSE, Arch and Alpine, and it also knows Unraid, Proxmox and TrueNAS when it meets them.

## 2. The menu

| Page | What it does |
|---|---|
| **Dashboard** (`/server`) | What the server is (OS, platform, CPU, memory, board, sensors, drives, network) and how it is doing: live charts, trends over 1 h / 6 h / 1 d / 7 d, health, recent activity |
| **Docker** | Containers, images, volumes, networks, stacks (Compose), registries, templates, logs, stats, a shell in a container |
| **Virtual Machines** | libvirt/KVM: list, start, stop, console, create, snapshots, networks, storage pools |
| **Files** | Browse, upload, download, edit, rename, delete, versions — inside the folders the owner allowed |
| **Storage** | Drives, partitions, SMART, mount, format, RAID (mdadm), ZFS, Btrfs, LVM, swap, network drives, NFS shares, encrypted drives |
| **SMB Shares** | Samba: shares, users, groups, connections |
| **Settings** (of the server) | System · Network (interfaces, VLAN, bridges, bonds, Wi-Fi, Bluetooth, WireGuard, Tailscale) · Remote Access · Users & Groups · Security · Services · Packages & Updates · Boot & Kernel · Processes · Logs · Scheduled Jobs · DNS · Time · Certificates · Backup & Recovery · Monitoring & Alerts · Diagnostics · Advanced · Terminal · Configuration Files · Server Tools |
| **AI Chat** | An assistant that looks at the server and changes it by running commands — through one guarded tool, see §6. Also from Telegram |
| **AI Agents** | Install, update and sign in the vendors' own command-line agents (Claude Code, Codex, Gemini CLI, Antigravity CLI, Copilot CLI, Pi, Hermes) on the server; install, update and remove Orca, the app they are run from, as a service of its own (it answers nothing in AI Chat) |
| **Skills** | The skill library installed on the server for every agent |
| **Systems** | Servix's own services (API, worker, Redis, database, host agent): state, alerts, events |
| **Settings** (of the panel) | General, people and their roles, email, security policies, API keys, backup of the panel's own data, About & License, updates |
| **Profile** | Name, password, two-factor sign-in, passkeys, sessions, language |

## 3. The parts

```
Browser ──▶ web (Next.js, port 3210) ──/api/*──▶ api (NestJS, 127.0.0.1:3221) ──▶ PostgreSQL
                                                  │  └─▶ Redis ──▶ worker (email, clean-up)
                                                  └─▶ host agent (root, Unix socket) ──▶ the server
```

| Part | Folder | Runs as | Job |
|---|---|---|---|
| Web panel | `apps/web` | `servix-web` | The pages. The only part that listens on the network. Passes `/api/*` on to the API and holds no secret |
| API | `apps/api` | `servix` | Who is signed in, who may do what, the audit log, the database. Never touches the server itself |
| Worker | `apps/worker` | `servix` | Sends email; removes old records once a day |
| Host agent | `apps/host-agent` | `root` | The one program that reads and changes the server. Answers only on a Unix socket that the API alone can open, and only with the token |
| Redis | own instance, local only | `servix` | Queues, rate limits, short-lived state |
| PostgreSQL | the server's own | — | A database and a role of Servix's own |

Shared code lives in `packages/`: `types`, `validation` (Zod), `events`, `permissions`, `database` (Prisma),
`ai` (the agent CLIs and how each is run), `skills`, `auth`, `ui`, `config`.

**Why this split.** A panel that can do anything on a server has one dangerous program, and it should be small and
unreachable. So the host agent has no network port and no knowledge of people; the API knows people and rules but
has no root; the web panel faces the network and has neither secrets nor a way to the agent.

## 4. On the server's disk

| Path | What | Owner |
|---|---|---|
| `/opt/servix/app` | The program | root, read-only for the services |
| `/opt/servix/node` | A private Node.js | root |
| `/opt/servix/stacks` | Compose stacks deployed from the panel | root |
| `/etc/servix/servix.env` | Settings and secrets (API, worker) | root, readable by `servix` |
| `/etc/servix/agent.env` | The host agent's token and settings | root only |
| `/etc/servix/web.env` | What the web panel gets: where the API is. No secret | root, readable by `servix-web` |
| `/var/lib/servix` | Data: Redis, the agent's state, skills, `backups/` (copies of the database, root only) | `servix` |
| `/var/lib/servix-web` | The web panel's cache | `servix-web` |
| `/usr/local/bin/servix` | The command: status, logs, update, backup, restore, reset-password, https, uninstall | root |

Nothing that root runs can be written by a service user.

## 5. People and what they may do

- The first account of a new install owns the server. Nobody can register after that: people come in only when an
  administrator adds them.
- Roles (`packages/permissions`): **owner**, **admin** (an administrator the owner added), **operator** (looks, and
  starts and stops containers and virtual machines), **viewer** (looks only).
- Operators and viewers open only the parts of the server they were given: Docker, Virtual Machines, Files,
  Storage, SMB, Settings. AI Chat, AI Agents, Skills and the terminal are the administrators' alone.
- Every change is written to the audit log with who asked — also one that was refused or failed.
- Sign-in: password, optional two-factor, passkeys (passkeys in the browser only). API keys (`tsk_…`) for scripts;
  making one asks for the password again. Phone apps sign in with password and two-factor and keep the session
  as a token (BACKEND-ARCHITECTURE §5).

## 6. AI on the server

**AI Agents** installs the vendors' own CLIs on the server and lets the owner sign in to them in a web terminal.
Servix never touches their sign-in files and never calls a model itself: every answer in AI Chat is written by
one of these CLIs, run once, on the server.

**AI Chat.** The CLI runs as root, so its own ways of changing things are switched off — its shell, its file
writing — each by the means that CLI offers (a flag, a settings file, or for Antigravity a hook that refuses every
tool that is not reading). What it does to the server goes through one tool Servix gives it, `run_command`:

```
CLI ──run_command──▶ host agent (holds the call) ──▶ API: who asked, what does the command do?
                                                        ├─ only looks ─────────────▶ run it
                                                        ├─ changes something ──────▶ ask the person (or run it, in Sandbox Mode)
                                                        └─ every command: shown as a step, written to the audit log
```

Two modes, set by the owner: the assistant looks freely and **asks before every change** (the default), or
**Sandbox Mode**, where it may run anything. The same chat can be held from Telegram, in a private chat with a bot
the person connected.

**Skills** are files for the agents, installed on the server for all of them.

## 7. Installing and updating

- `curl -fsSL https://raw.githubusercontent.com/raushan2015/servix/main/install.sh | sudo sh` downloads a ready-made release where one fits the server
  (64-bit Intel/AMD, glibc 2.34 or newer) and builds from source otherwise.
- **Releases are signed.** The release job signs the checksum of the bundle with an Ed25519 key; the installer
  carries the public half and installs no download whose signature does not fit, and never an older release over a
  newer one.
- **An update has a way back.** `servix update` (or Update in the panel) keeps the version in place beside the
  new one, stops the panel, copies the database, updates it and starts the new version. When any step fails or the
  new version does not answer, the version from before is put back by itself, with the database as it was.
  `servix backup` and `servix restore` do the copy and the way back by hand; the host agent makes a copy once a
  day by itself, and Settings › Database lists the copies and starts one. The newest seven are kept.
- Every push to `main` is tagged and published as the newest release; work happens on `dev`.
- Servix is free, open-source software (AGPL-3.0-only) with no trial limits or license keys.

## 8. Data

PostgreSQL through Prisma (`packages/database/prisma/schema.prisma`): accounts and sign-in (`user`, `session`,
`account`, `verification`, `two_factor`, `passkey`, `api_key`), the workspace and its people (`organization`,
`member`), what happened (`audit_log`, `activity`, `system_event`, `alert`, `notification`), settings (`setting`,
`server_setting`), Servix's services (`service`) and AI Chat (`chat`, `chat_message`).

What describes the server itself — containers, drives, users, services — is not stored: it is read from the server
each time. The host agent keeps only its own state (metric history, backup jobs, long tasks) in
`/var/lib/servix/agent`.

Records the server writes by itself are removed after a fixed time (`packages/database/src/retention.ts`): audit
log 365 days; activity, system events, notifications and resolved alerts 90 days; a Telegram conversation 30 days after
`/new` put it aside (a conversation deleted on the page is gone at once, with its messages); sessions and codes a day after they ended.

## 9. Repository layout

```
apps/web          Next.js: app/ (routes), features/<domain>/, components/, lib/, locales/
apps/api          NestJS: core/ (auth, tenancy, errors, events, host agent client), modules/<domain>/
apps/worker       BullMQ worker
apps/host-agent   the root daemon: collectors/, docker/, vm/, files/, storage/, smb/, settings/<page>/, runtime/ (AI)
packages/*        shared code (see §3)
infrastructure/   native/ (setup.sh, the `servix` command), docker/ (the development stack)
install.sh        the installer            uninstall.sh   the uninstaller
scripts/          build-release.sh, screenshot.mjs, agent-in-container.sh, language tools
docs/             this folder (not part of a release)
```

## 10. Rules of the house

- The product as it runs is the reference. Ask before adding anything nobody asked for.
- Every text a person reads is `t('English text')`; run `./lang-sync.sh` after changing text.
- One query or command per file in the API, one component or action hook per file in the web app.
- New screens follow the look of the existing ones (`scripts/screenshot.mjs`).
- Work on `dev`; `main` is the release.
