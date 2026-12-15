<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# @servix/host-agent

The one program that touches the server, behind every page of **My Server** and behind AI Chat
(docs/BACKEND-ARCHITECTURE.md §7). It reads the server and changes it, as root, for the API — which decides who may
ask. It detects everything itself — OS (Unraid, Proxmox, TrueNAS, Ubuntu, Debian, Fedora/RHEL, Alpine, Arch, other
Linux), platform (bare metal / VM / LXC), CPU, RAM (SMBIOS), board/BIOS/chipset, hwmon
temperatures and fans, SMART disk health, mounts (incl. LVM/LUKS/md stacks), network,
Docker and KVM — and samples CPU/RAM/network/disk I/O every 5 s (history: 1 h at 5 s,
1 day at 1 min, 7 days at 10 min, persisted in its state volume).

Security model
- On a server it is the system service `servix-agent`, running as root from a program folder only root can
  write to. In development it is a privileged container (`pid: host`) that enters the server's namespaces.
- No TCP port: it serves JSON on a Unix socket (`/run/servix/host-agent.sock`) that only the API's user can
  open, and every request needs `HOST_AGENT_TOKEN`. The web panel's user cannot reach it.
- It receives no database or sign-in secrets and knows nothing of people. The API exposes it at
  `/api/v1/server/*` behind roles, the parts of the server a person may open, and the audit log.
- A command has a time limit; when it is up, the command and everything it started are stopped (`spawn-group.ts`).

My Server › Settings (these change the server; the API allows them to administrators and to people given the Settings part):
- Boot & Kernel (`/v1/boot/*`): kernels (`/lib/modules` + images), GRUB / systemd-boot / syslinux
  config (every file Servix edits is backed up once as `*.servix-orig` for "Reset to Default";
  `/etc/default/grub` is `sh -n`-checked and rolled back if `update-grub` fails), UEFI order
  (`efibootmgr`), modules, initramfs (update-initramfs/dracut/mkinitcpio/mkinitfs), kernel packages
  (apt/dnf/yum/zypper/pacman), reboot modes.
- Processes (`/v1/procs/*`): `/proc` directly; CPU % from two snapshots. PID 1, 2 and the agent itself
  can never be signalled. Environment values that look like secrets are masked.
- Logs (`/v1/logs/*`): journald when it runs, else `/var/log` files and `dmesg`; Docker container
  logs; custom files (state dir `log-sources.json`, limited to a few roots).
- Scheduled Jobs (`/v1/jobs/*`): Servix jobs live in `/var/lib/servix/cron` (jobs.json, one
  script per job, the `run` wrapper that records start/end/exit code/output) and in a marked block of
  root's crontab (`crontab -`, so cronie, Vixie cron, dcron and busybox all work). Other crontab lines
  are listed read-only.
