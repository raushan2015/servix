<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Roadmap

What Servix does today and what is still open. Rewritten 2026-10-12 for the product as it runs — a server
management tool. The plan of the AI office of earlier versions is gone with it (tag `ai-office-final`).

The list of known faults, each with its evidence and how to check the fix, is `SERVIX-AUDIT.md` in the
root of the repository; the open items below point at it by number.

## Done

**The server (My Server).** Every page works end to end: web → API (role, part of the server, audit) → host
agent → the server.

- [x] Dashboard: detected OS and platform, CPU, memory, board, sensors, SMART, network, storage, health, live
      charts and trends, activity from the server's logs
- [x] Docker: containers, images, volumes, networks, stacks, registries, templates, logs, stats, shell
- [x] Virtual Machines (libvirt): list, start, stop, console, create, snapshots, networks, storage pools
- [x] Files: browse, upload, download, edit, rename, delete, preview, versions — inside allowed folders
- [x] Storage: drives, partitions, SMART, mount, format, wipe, fsck, benchmark; RAID (mdadm), ZFS, Btrfs, LVM,
      scheduled snapshots; swap; network drives; NFS shares; encrypted drives (LUKS2)
- [x] SMB Shares: Samba install, shares, users, groups, connections, settings
- [x] Settings: System, Network (VLAN, bridges, bonds, Wi-Fi, Bluetooth, WireGuard, Tailscale), Remote Access,
      Users & Groups, Security, Services, Packages & Updates, Boot & Kernel, Processes, Logs, Scheduled Jobs,
      DNS, Time, Certificates, Backup & Recovery, Monitoring & Alerts, Diagnostics, Advanced, Terminal,
      Configuration Files, Server Tools
- [x] Long work on the server runs detached and survives a restart of the agent
- [x] No systemd or apt assumption: OpenRC, apk, dnf, pacman and zypper paths tried in throwaway containers

**People.**

- [x] The first account owns the server; nobody registers after that
- [x] Administrators add people, give a role (admin, operator, viewer) and the parts of the server each may open
- [x] Password, two-factor sign-in, passkeys, sessions, API keys (password again to make one)
- [x] `servix reset-password` for an account that cannot sign in

**AI.**

- [x] AI Agents: install, update, sign in and remove the vendors' CLIs on the server
- [x] AI Chat: answers written by those CLIs; everything they do goes through `run_command`, judged, shown and
      recorded; two modes (ask before every change · Sandbox Mode); also from Telegram (private chat only)
- [x] Every CLI's own shell and file writing are off in AI Chat — Antigravity's by a hook, since it has no flag
- [x] Skills: the library, installed on the server for every agent

**The install.**

- [x] Native install on Debian, Ubuntu, Fedora, RHEL family, openSUSE, Arch, Alpine (systemd or OpenRC)
- [x] Ready-made, signed releases; the installer refuses a download whose signature does not fit
- [x] An update copies the database first and puts the version from before back by itself when the new one
      does not start; `servix backup` and `servix restore` by hand
- [x] The web panel runs as a user of its own without secrets; the program folder belongs to root
- [x] Old records are removed after a fixed time; log files are rotated on OpenRC
- [x] A command whose time is up is stopped together with what it started
- [x] Audit log of every change, including one that failed
- [x] Languages: every text through `t()`, translated by `./lang-sync.sh`
- [x] CI on every push to `dev` and `main`: lint, types, unit and integration tests, build

## Open

From the audit (number in brackets):

- [ ] API keys reach everything their owner may do: scopes and an expiry date (SEC-06)
- [ ] Telegram: "yes" approves every command that is waiting, not one (SEC-12)
- [ ] File share links cannot be listed or taken back (SEC-13)
- [ ] Audit log: wrong passwords at sign-in and what is typed in a terminal are not recorded; a crash between
      a change and its record loses the record (SEC-14)
- [ ] Conversations are passed to the agent CLIs on the command line, where `ps` shows them (SEC-15)
- [ ] Say in the README and on the license page what is sent to techshan.app (SEC-17)
- [ ] HTTP is the default: say so clearly at install and in the panel, with the way to HTTPS (SEC-09, accepted)
- [ ] "Create Snapshot" runs only the first backup job (BUG-03)
- [ ] Dashboard "Backup Status" and the Systems page "Environments" card do not show real state (INC-04, INC-05)
- [ ] Restore of Btrfs snapshots and of archives; what a ZFS rollback destroys is not shown first (INC-06)
- [ ] The release job on `main` does not wait for the integration tests (ARC-02)
- [ ] A restart in the middle of an answer of AI Chat leaves the CLI running with nobody reading it (ARC-03)
- [ ] Missing constraints and indexes in the database (ARC-05)
- [ ] Rate limits stop when Redis is down or full (ARC-07)
- [ ] The release is built on a machine that also hosts production (ARC-08)
- [ ] Services: more confinement, readiness ordering (ARC-09)
- [ ] Phone layout: small tap targets, a page wider than the screen (UX-01)
- [ ] An update of an install that was built from source has no way back for the program (the database copy is
      made); the way back covers ready-made releases

Not tested for lack of a machine:

- [ ] EFI boot order and reboot to firmware (needs an EFI machine); SELinux (needs Fedora/RHEL booted for real)
- [ ] Bluetooth pairing (no device was in range)
- [ ] Wi-Fi on servers without NetworkManager (iwd, wpa_supplicant alone); WPA-Enterprise

Later:

- [ ] Tablet and phone layouts for every screen (ADR 0002 §4)
- [ ] Light theme
