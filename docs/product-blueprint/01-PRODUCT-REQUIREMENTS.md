<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Servix Product Requirements

**Product:** Servix by TECHSHAN  
**Category:** Self-hosted Linux server management software  
**Scope:** Existing Servix application only. No Servix OS, custom distribution, kernel or bootable image project.

## Product summary
Servix is a control panel installed directly on an existing Linux server. Owners and authorized team members use a browser or supported mobile client to inspect and manage that host. Servix is an application, not a replacement for the host distribution, kernel, hypervisor or container runtime.

## Goals
- Make common Linux server administration accessible through a browser.
- Show host identity, health, capacity, trends and recent activity.
- Manage Docker containers and Compose stacks.
- Manage KVM/libvirt virtual machines.
- Manage files, SMB shares, storage, network and system settings.
- Support owner, admin, operator and viewer access with server-area restrictions.
- Provide AI assistance through a guarded and auditable command path.
- Provide native installation, update, backup, recovery and licensing.

## Non-goals
- Building or distributing a Servix Linux operating system.
- Replacing Linux, the kernel, init system, package manager, bootloader, Docker or KVM.
- Reintroducing the retired AI office, AI CEO, goals, projects, tasks or 2D/3D office.
- Running AI agents as unrestricted root administrators outside Servix controls.
- Managing a fleet of servers as a central cloud control plane without approved scope.

## Users
| Role | Responsibility |
|---|---|
| Owner | Full control, team, policy, license and recovery |
| Admin | Manage server and panel within granted rights |
| Operator | Operational access to assigned areas |
| Viewer | Read-only access to assigned areas |

The first account becomes the owner. Further users are added by an administrator. The API enforces all permissions. Hiding a menu item is not authorization.

## Product capabilities

### Dashboard
Detect OS/platform, CPU, memory, board/BIOS, sensors, fans, SMART, mounts, storage and network where supported. Show resource metrics, historical trends, health and recent activity.

### Docker
Inspect and manage containers, images, volumes, networks, Compose stacks, registries and templates. View logs/statistics and open an authorized container shell.

### Virtual machines
Manage KVM/libvirt VMs, lifecycle, creation, browser console, snapshots, virtual networks and storage pools.

### Files and SMB
Browse only configured roots. Upload, download, preview, edit, rename, delete and version files where implemented. Manage Samba shares, users, groups and connections.

### Storage
Inspect disks, partitions, SMART, mounts and filesystems. Manage supported RAID, ZFS, Btrfs, LVM, swap, network drives, NFS and encrypted storage. Destructive operations need exact target identification and explicit confirmation.

### Server settings
System, network, remote access, users/groups, security, services, packages/updates, boot/kernel, processes, logs, scheduled jobs, DNS, time, certificates, backup/recovery, monitoring, diagnostics, terminal, configuration files and server tools.

### AI Chat, AI Agents and Skills
AI Chat uses a supported vendor CLI and a Servix-controlled run_command tool. Default policy asks before changes; Sandbox Mode is an explicit higher-risk setting. Commands and outcomes are shown and audited. Telegram is a private alternate channel. AI Agents installs/updates vendor CLIs; Skills are shared files for those agents. Orca is a separately managed service, not the AI Chat runtime.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| PR-01 | Host identity and health | Dashboard reports detected host details and available metrics |
| PR-02 | Resource history | Supported metrics sampled and displayed for documented periods |
| PR-03 | Docker | Authorized lifecycle and stack operations work end to end |
| PR-04 | VMs | Authorized libvirt operations work end to end |
| PR-05 | Storage safety | Destructive operations revalidate exact targets and confirm impact |
| PR-06 | File boundaries | Paths cannot escape configured roots |
| PR-07 | Access control | API enforces role and area access for every protected route |
| PR-08 | Audit | Changes, denials and failures are attributable |
| PR-09 | AI approval | Default policy requires approval for changes and ambiguous commands |
| PR-10 | Long tasks | Long operations survive host-agent restarts and expose progress |
| PR-11 | Recovery | Servix data backup and restore are tested |
| PR-12 | Updates | Release integrity and recovery behaviour are verified |
| PR-13 | Compatibility | Host operations account for distro, init and installed tools |
| PR-14 | Mobile | Mobile uses shared API/auth contracts |
| PR-15 | Localization | User-visible web text follows existing i18n workflow |

## Constraints
- Servix runs on an existing Linux host and uses its tools/APIs.
- Host agent is privileged and is a high-impact trust boundary.
- Web and API processes must not run as root.
- Capabilities depend on distribution, hardware, kernel, drivers and installed utilities.
- The live product and current source are authoritative; historical mockups/docs must not reintroduce removed features.

## Success measures
Track first-install success, update/restore success, authorization/audit test coverage, distro-specific failure rates, time to diagnose host health issues, mobile task completion and security findings closed with reproducible verification. A page existing is not proof that its full browser-to-host workflow works.
