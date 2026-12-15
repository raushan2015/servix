// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageManagerKey, ServerToolGroup } from '@servix/types';
import { prepareNutInstall } from './nut-install.js';

/** Start a service now and at every boot, on systemd or OpenRC; quiet where neither runs it. */
const enable = (...units: string[]) =>
  `if [ -d /run/systemd/system ]; then ${units.map((u) => `systemctl enable --now ${u} 2>/dev/null`).join(' || ')} || true; elif command -v rc-update >/dev/null 2>&1; then ${units.map((u) => `{ rc-update add ${u} default && rc-service ${u} start; } 2>/dev/null`).join(' || ')} || true; fi`;

/** Fetch an installer script into memory first: `curl … | sh` in POSIX sh returns sh's exit code (0 on empty stdin when the download fails). */
const webScript = (url: string) =>
  `s=$(if command -v curl >/dev/null; then curl -fsSL ${url}; else wget -qO- ${url}; fi) && [ -n "$s" ] && printf '%s\\n' "$s" | sh`;

export interface ToolSpec {
  key: string;
  name: string;
  description: string;
  group: ServerToolGroup;
  usedBy: string;
  /** Programs that must all be on the host's PATH; `a|b` accepts either. */
  check: string[];
  /** Optional capability probe, after the binaries are found (catalog-owned shell only). */
  probe?: string;
  /** Package names per package manager; `default` covers the rest, null = not carried there. */
  packages?: Partial<Record<PackageManagerKey, string[] | null>> & { default?: string[] };
  /** The tool's own installer (one command), used where `packages` names nothing for the package manager. */
  script?: string;
  /** Preparation in an install subshell; cleanup traps are scoped to this tool. */
  before?: string;
  /** Shell run after a successful install (start the service, load a module). */
  after?: string;
}

/**
 * Every host program a page of the panel works with. The Server Tools page is
 * this list with a tick box per line; the Install buttons inside the pages
 * install from the same entries, so names are kept in one place.
 */
export const TOOLS: ToolSpec[] = [
  // ── Storage ──
  { key: 'smartmontools', name: 'smartmontools', group: 'Storage', usedBy: 'Storage', check: ['smartctl'], description: 'Reads drive health (SMART) and runs drive self-tests.', packages: { default: ['smartmontools'] } },
  { key: 'nvme-cli', name: 'nvme-cli', group: 'Storage', usedBy: 'Storage', check: ['nvme'], description: 'Reads wear, temperature and error counts of NVMe drives.', packages: { default: ['nvme-cli'] } },
  { key: 'parted', name: 'parted', group: 'Storage', usedBy: 'Storage', check: ['parted'], description: 'Creates, resizes and deletes partitions.', packages: { default: ['parted'] } },
  { key: 'gdisk', name: 'gdisk', group: 'Storage', usedBy: 'Storage', check: ['sgdisk'], description: 'Writes and repairs GPT partition tables.', packages: { default: ['gdisk'], pacman: ['gptfdisk'], zypper: ['gptfdisk'], apk: ['sgdisk'] } },
  { key: 'e2fsprogs', name: 'ext2/ext3/ext4 tools', group: 'Storage', usedBy: 'Storage', check: ['e2fsck', 'resize2fs'], description: 'Checks, repairs and resizes ext2, ext3 and ext4 filesystems.', packages: { default: ['e2fsprogs'], emerge: ['sys-fs/e2fsprogs'] } },
  { key: 'xfs', name: 'XFS tools', group: 'Storage', usedBy: 'Storage', check: ['mkfs.xfs'], description: 'Formats, grows and repairs XFS drives.', packages: { default: ['xfsprogs'] } },
  { key: 'fat', name: 'FAT and exFAT tools', group: 'Storage', usedBy: 'Storage', check: ['mkfs.vfat', 'mkfs.exfat'], description: 'Formats USB sticks and memory cards as FAT32 or exFAT.', packages: { default: ['dosfstools', 'exfatprogs'] } },
  { key: 'ntfs', name: 'NTFS tools', group: 'Storage', usedBy: 'Storage', check: ['mkfs.ntfs'], description: 'Formats, mounts and repairs Windows (NTFS) drives.', packages: { default: ['ntfs-3g'], dnf: ['ntfs-3g', 'ntfsprogs'], yum: ['ntfs-3g', 'ntfsprogs'], zypper: ['ntfs-3g', 'ntfsprogs'], apk: ['ntfs-3g', 'ntfs-3g-progs'] } },
  { key: 'hdparm', name: 'hdparm', group: 'Storage', usedBy: 'Storage', check: ['hdparm'], description: 'Controls SATA drive power, standby spindown and write-cache settings.', packages: { default: ['hdparm'], emerge: ['sys-apps/hdparm'] } },
  { key: 'fio', name: 'fio', group: 'Storage', usedBy: 'Storage', check: ['fio'], description: 'Benchmarks disk IOPS, latency and sequential throughput.', packages: { default: ['fio'], slackpkg: null, emerge: ['sys-block/fio'] } },
  { key: 'mdadm', name: 'mdadm', group: 'Storage', usedBy: 'Backup & Recovery › Manage RAID', check: ['mdadm'], description: 'Builds and repairs software RAID arrays.', packages: { default: ['mdadm'] } },
  { key: 'lvm', name: 'LVM', group: 'Storage', usedBy: 'Backup & Recovery › Manage RAID', check: ['vgs'], description: 'Volume groups and logical volumes that grow and take snapshots.', packages: { default: ['lvm2'] } },
  { key: 'btrfs', name: 'Btrfs tools', group: 'Storage', usedBy: 'Backup & Recovery › Manage RAID', check: ['btrfs'], description: 'Btrfs volumes over several drives, with subvolumes and snapshots.', packages: { default: ['btrfs-progs'], zypper: ['btrfsprogs'] } },
  {
    key: 'zfs',
    name: 'ZFS',
    group: 'Storage',
    usedBy: 'Backup & Recovery › Manage RAID',
    check: ['zpool'],
    description: 'ZFS pools, datasets and snapshots.',
    packages: { default: ['zfs'], apt: ['zfsutils-linux'], pacman: ['zfs-utils'] },
    after: 'modprobe zfs || echo "The ZFS kernel module could not be loaded — this kernel may need the zfs-dkms package."',
  },
  { key: 'cryptsetup', name: 'cryptsetup', group: 'Storage', usedBy: 'Storage › Encrypted drives', check: ['cryptsetup'], description: 'Encrypts drives with LUKS and unlocks them.', packages: { default: ['cryptsetup'] } },

  // ── File sharing ──
  { key: 'samba', name: 'Samba', group: 'File sharing', usedBy: 'SMB Shares', check: ['smbd'], description: 'Shares folders with Windows, macOS and Linux computers (SMB).', packages: { default: ['samba'] }, after: enable('smbd', 'smb', 'samba') },
  { key: 'nfs-server', name: 'NFS server', group: 'File sharing', usedBy: 'Storage › NFS shares', check: ['exportfs'], description: 'Shares folders with other Linux machines over NFS.', packages: { default: ['nfs-utils'], apt: ['nfs-kernel-server'], zypper: ['nfs-kernel-server'] } },
  { key: 'nfs-client', name: 'NFS client', group: 'File sharing', usedBy: 'Storage › Network drives', check: ['mount.nfs'], description: 'Mounts NFS folders of another machine on this server.', packages: { default: ['nfs-utils'], apt: ['nfs-common'], zypper: ['nfs-client'] } },
  { key: 'cifs', name: 'SMB client (cifs-utils)', group: 'File sharing', usedBy: 'Storage › Network drives', check: ['mount.cifs'], description: 'Mounts Windows and NAS shares on this server.', packages: { default: ['cifs-utils'] } },
  { key: 'acl', name: 'acl', group: 'File sharing', usedBy: 'SMB Shares', check: ['setfacl'], description: 'Per-user folder permissions for shared folders.', packages: { default: ['acl'] } },

  // ── Network ──
  { key: 'wireguard', name: 'WireGuard', group: 'Network', usedBy: 'Network › VPN', check: ['wg', 'wg-quick'], description: 'Runs your own VPN tunnels and client profiles.', packages: { default: ['wireguard-tools'] } },
  {
    key: 'tailscale',
    name: 'Tailscale',
    group: 'Network',
    usedBy: 'Network › VPN',
    check: ['tailscale'],
    description: 'Private network between your devices, reachable from anywhere.',
    script: webScript('https://tailscale.com/install.sh'),
    after: enable('tailscaled'),
  },
  { key: 'bluetooth', name: 'Bluetooth (BlueZ)', group: 'Network', usedBy: 'Network › Bluetooth', check: ['bluetoothctl'], description: 'Pairs and connects Bluetooth devices.', packages: { default: ['bluez'], pacman: ['bluez', 'bluez-utils'] }, after: enable('bluetooth') },
  { key: 'ethtool', name: 'ethtool', group: 'Network', usedBy: 'Network', check: ['ethtool'], description: 'Shows link speed, duplex and driver of network ports.', packages: { default: ['ethtool'] } },
  { key: 'networkmanager', name: 'NetworkManager (nmcli)', group: 'Network', usedBy: 'Network › Wi-Fi, DNS', check: ['nmcli'], description: 'Scans and connects Wi-Fi networks and manages network profiles.', packages: { default: ['NetworkManager'], apt: ['network-manager'], pacman: ['networkmanager'], apk: ['networkmanager', 'networkmanager-cli'], emerge: ['net-misc/networkmanager'], nix: ['networkmanager'] } },
  { key: 'ping', name: 'ping (iputils)', group: 'Network', usedBy: 'Network › Diagnostics', check: ['ping'], description: 'Tests host reachability and round-trip latency over ICMP.', packages: { default: ['iputils'], apt: ['iputils-ping'], apk: ['iputils-ping'], emerge: ['net-misc/iputils'] } },
  { key: 'curl', name: 'curl', group: 'Network', usedBy: 'Network › Diagnostics, Packages', check: ['curl'], description: 'Runs speed tests and fetches repository keys and installer scripts.', packages: { default: ['curl'], slackpkg: ['curl', 'nghttp2', 'brotli', 'cyrus-sasl'], emerge: ['net-misc/curl'] } },
  { key: 'traceroute', name: 'traceroute', group: 'Network', usedBy: 'Network › Diagnostics', check: ['traceroute'], description: 'Shows the route packets take to another address.', packages: { default: ['traceroute'] } },
  { key: 'mtr', name: 'mtr', group: 'Network', usedBy: 'Network › Diagnostics', check: ['mtr'], description: 'Measures packet loss and delay at every hop of a route.', packages: { default: ['mtr'], apt: ['mtr-tiny'] } },
  { key: 'dnsutils', name: 'DNS utilities (dig)', group: 'Network', usedBy: 'Network › Diagnostics, DNS', check: ['dig'], description: 'Queries DNS records, DNSSEC and authoritative servers with dig.', packages: { default: ['bind-utils'], apt: ['bind9-dnsutils'], pacman: ['bind'], apk: ['bind-tools'], slackpkg: ['bind'], emerge: ['net-dns/bind-tools'], nix: ['dig'] } },
  { key: 'iperf3', name: 'iperf3', group: 'Network', usedBy: 'Network › Diagnostics', check: ['iperf3'], description: 'Measures TCP and UDP bandwidth between servers.', packages: { default: ['iperf3'], slackpkg: null, emerge: ['net-misc/iperf'] } },

  // ── Security ──
  { key: 'firewall', name: 'Firewall (ufw or firewalld)', group: 'Security', usedBy: 'Security › Firewall', check: ['ufw|firewall-cmd'], description: 'Allows or blocks ports and addresses; installed switched off.', packages: { default: ['ufw'], dnf: ['firewalld'], yum: ['firewalld'], microdnf: ['firewalld'], zypper: ['firewalld'] } },
  { key: 'fail2ban', name: 'Fail2ban', group: 'Security', usedBy: 'Security › Fail2ban', check: ['fail2ban-client'], description: 'Blocks addresses that keep failing to sign in.', packages: { default: ['fail2ban'] }, after: `${enable('fail2ban')}; [ -d /run/systemd/system ] || command -v rc-update >/dev/null 2>&1 || { [ -x /etc/init.d/fail2ban ] && /etc/init.d/fail2ban start; } || true` },
  { key: 'ssh', name: 'OpenSSH server', group: 'Security', usedBy: 'Remote Access', check: ['sshd'], description: 'Remote shell and file transfer (SSH, SFTP).', packages: { default: ['openssh-server'], pacman: ['openssh'], xbps: ['openssh'], emerge: ['net-misc/openssh'], zypper: ['openssh'] }, after: 'ssh-keygen -A 2>/dev/null || true' },
  { key: 'sudo', name: 'sudo', group: 'Security', usedBy: 'Users & Groups', check: ['sudo'], description: 'Lets chosen users run commands as administrator.', packages: { default: ['sudo'] } },
  { key: 'openssl', name: 'OpenSSL', group: 'Security', usedBy: 'Certificates, Virtual Machines', check: ['openssl'], description: 'Generates CSRs, inspects TLS certificates and hashes VM install passwords.', packages: { default: ['openssl'], emerge: ['dev-libs/openssl'] } },
  { key: 'certbot', name: 'Certbot', group: 'Security', usedBy: 'Certificates', check: ['certbot'], description: "Gets and renews free TLS certificates from Let's Encrypt.", packages: { default: ['certbot'], zypper: ['python3-certbot'] } },
  { key: 'apparmor-utils', name: 'AppArmor utilities', group: 'Security', usedBy: 'Security › Mandatory Access Control', check: ['aa-enforce'], description: 'Switches AppArmor security profiles between enforce, complain and disabled.', packages: { apt: ['apparmor-utils'], zypper: ['apparmor-utils'], pacman: ['apparmor'], xbps: ['apparmor'], emerge: ['sys-apps/apparmor-utils'] } },
  { key: 'auto-updates', name: 'Automatic security updates', group: 'Security', usedBy: 'Security › Security Updates, Packages', check: ['unattended-upgrade|dnf-automatic|dnf5-automatic|yum-cron|/usr/sbin/yum-cron'], description: 'Installs security updates automatically on Debian, Ubuntu and RHEL-family servers.', packages: { apt: ['unattended-upgrades'], dnf: ['dnf-automatic'], yum: ['yum-cron'] } },

  // ── Backup ──
  { key: 'rsync', name: 'rsync', group: 'Backup', usedBy: 'Backup & Recovery', check: ['rsync'], description: 'Copies backups to another folder or server.', packages: { default: ['rsync'] } },
  { key: 'rclone', name: 'rclone', group: 'Backup', usedBy: 'Backup & Recovery', check: ['rclone'], description: 'Copies backups to cloud storage (S3, Google Drive, Backblaze and more).', packages: { default: ['rclone'] } },
  { key: 'restic', name: 'restic', group: 'Backup', usedBy: 'Backup & Recovery', check: ['restic'], description: 'Encrypted, deduplicated backup repositories.', packages: { default: ['restic'] } },
  { key: 'borg', name: 'BorgBackup', group: 'Backup', usedBy: 'Backup & Recovery', check: ['borg'], description: 'Compressed, deduplicated backup archives.', packages: { default: ['borgbackup'], pacman: ['borg'] } },
  { key: 'timeshift', name: 'Timeshift', group: 'Backup', usedBy: 'Backup & Recovery', check: ['timeshift'], description: 'System restore points you can roll back to.', packages: { default: ['timeshift'], apk: null, zypper: null } },

  // ── Virtual machines ──
  {
    key: 'libvirt',
    name: 'KVM and libvirt',
    group: 'Virtual machines',
    usedBy: 'Virtual Machines',
    check: ['libvirtd|virtqemud'],
    description: 'Runs virtual machines on this server.',
    packages: {
      default: ['qemu-kvm', 'libvirt'],
      apt: ['qemu-system-x86', 'qemu-utils', 'libvirt-daemon-system', 'libvirt-clients', 'ovmf'],
      dnf: ['qemu-kvm', 'libvirt', 'edk2-ovmf'],
      pacman: ['qemu-base', 'libvirt', 'dnsmasq', 'edk2-ovmf'],
      zypper: ['qemu-x86', 'libvirt', 'qemu-ovmf-x86_64'],
      apk: ['qemu-system-x86_64', 'qemu-img', 'libvirt-daemon', 'libvirt-qemu', 'ovmf'],
    },
    after: enable('libvirtd'),
  },
  {
    key: 'swtpm',
    name: 'swtpm (Software TPM)',
    group: 'Virtual machines',
    usedBy: 'Virtual Machines',
    check: ['swtpm'],
    description: 'Emulates a TPM 2.0 chip for Windows 11 and Secure Boot virtual machines.',
    packages: {
      default: ['swtpm'],
      apt: ['swtpm', 'swtpm-tools'],
      dnf: ['swtpm', 'swtpm-tools'],
      yum: ['swtpm', 'swtpm-tools'],
      microdnf: ['swtpm', 'swtpm-tools'],
      slackpkg: null,
      emerge: ['app-crypt/swtpm'],
    },
  },
  {
    key: 'virtiofsd',
    name: 'virtiofsd',
    group: 'Virtual machines',
    usedBy: 'Virtual Machines',
    check: ['virtiofsd|/usr/libexec/virtiofsd|/usr/lib/qemu/virtiofsd|/usr/lib/virtiofsd'],
    description: 'Shares host folders with virtual machines over fast virtiofs.',
    packages: { default: ['virtiofsd'], slackpkg: null, emerge: ['app-emulation/virtiofsd'] },
  },

  // ── Containers ──
  {
    key: 'docker',
    name: 'Docker',
    group: 'Containers',
    usedBy: 'Docker, AI agent workspaces',
    check: ['docker'],
    description: 'Runs containers and Compose stacks.',
    packages: { apk: ['docker', 'docker-cli-compose'], pacman: ['docker', 'docker-compose'], zypper: ['docker', 'docker-compose'] },
    script: webScript('https://get.docker.com'),
    after: enable('docker'),
  },
  {
    key: 'nvidia-container-toolkit',
    name: 'NVIDIA Container Toolkit',
    group: 'Containers',
    usedBy: 'Docker (GPU passthrough)',
    check: ['nvidia-ctk'],
    description: 'Exposes NVIDIA GPUs to Docker containers via the NVIDIA runtime.',
    packages: { default: ['nvidia-container-toolkit'], apk: null, slackpkg: null, emerge: ['app-containers/nvidia-container-toolkit'] },
    after: 'if command -v docker >/dev/null 2>&1; then nvidia-ctk runtime configure --runtime=docker >/dev/null 2>&1 || true; fi',
  },

  // ── System ──
  {
    key: 'nut',
    before: prepareNutInstall,
    name: 'NUT UPS tools (USB discovery)',
    group: 'System',
    usedBy: 'UPS',
    check: ['upsc', 'upscmd', 'upsd', 'upsmon', 'nut-scanner'],
    probe: 'nut-scanner -a 2>/dev/null | grep -qw USB',
    description: 'UPS monitoring, control, nut-scanner and USB drivers. Configure your UPS after installation.',
    packages: {
      apt: ['nut-client', 'nut-server', 'libusb-1.0-0'],
      dnf: ['nut', 'nut-client', 'libusb1'],
      yum: ['nut', 'nut-client', 'libusb1'],
      microdnf: ['nut', 'nut-client', 'libusb1'],
      pacman: ['nut', 'libusb'],
      apk: ['nut', 'libusb'],
    },
    after: 'command -v upsc >/dev/null && command -v upscmd >/dev/null && command -v upsd >/dev/null && command -v upsmon >/dev/null && command -v nut-scanner >/dev/null && nut-scanner -a 2>/dev/null | grep -qw USB || { echo "NUT installation is incomplete: command tools or USB scanning support are unavailable."; exit 1; }',
  },
  { key: 'chrony', name: 'chrony', group: 'System', usedBy: 'Time Synchronization', check: ['chronyc'], description: 'Keeps the clock exact from time servers and shows each source.', packages: { default: ['chrony'] }, after: enable('chrony', 'chronyd') },
  { key: 'sensors', name: 'lm-sensors', group: 'System', usedBy: 'Dashboard, Monitoring & Alerts', check: ['sensors'], description: 'Reads temperatures, fan speeds and voltages.', packages: { default: ['lm-sensors'], dnf: ['lm_sensors'], yum: ['lm_sensors'], pacman: ['lm_sensors'], zypper: ['sensors'] } },
  { key: 'pciutils', name: 'pciutils (lspci)', group: 'System', usedBy: 'Dashboard, Virtual Machines', check: ['lspci'], description: 'Identifies motherboard chipset, GPUs and PCI devices for VM passthrough.', packages: { default: ['pciutils'], emerge: ['sys-apps/pciutils'] } },
  { key: 'usbutils', name: 'usbutils (lsusb)', group: 'System', usedBy: 'Virtual Machines, UPS', check: ['lsusb'], description: 'Lists connected USB devices for VM passthrough and UPS diagnostics.', packages: { default: ['usbutils'], emerge: ['sys-apps/usbutils'] } },
  { key: 'dmidecode', name: 'dmidecode', group: 'System', usedBy: 'Dashboard', check: ['dmidecode'], description: 'Reads SMBIOS tables for RAM generation and installed memory modules.', packages: { default: ['dmidecode'], emerge: ['sys-apps/dmidecode'] } },
  { key: 'sysstat', name: 'sysstat (iostat)', group: 'System', usedBy: 'Diagnostics, Monitoring & Alerts', check: ['iostat', 'mpstat'], description: 'Reports detailed CPU, disk I/O wait and system performance statistics.', packages: { default: ['sysstat'], emerge: ['app-admin/sysstat'] } },
  { key: 'cron', name: 'cron', group: 'System', usedBy: 'Scheduled Jobs', check: ['crontab'], description: 'Runs commands on a schedule.', packages: { default: ['cronie'], apt: ['cron'], zypper: ['cron'], apk: ['busybox-openrc'] }, after: enable('cron', 'crond', 'cronie') },
  { key: 'tmux', name: 'tmux', group: 'System', usedBy: 'Terminal › Connections', check: ['tmux'], description: 'Keeps terminal sessions running in the background after you disconnect.', packages: { default: ['tmux'], emerge: ['app-misc/tmux'] } },
  { key: 'python3', name: 'Python 3', group: 'System', usedBy: 'Automations', check: ['python3'], description: 'Runs Python automation scripts on this server.', packages: { default: ['python3'], pacman: ['python'], emerge: ['dev-lang/python'] } },
  { key: 'shellcheck', name: 'ShellCheck', group: 'System', usedBy: 'Automations', check: ['shellcheck'], description: 'Checks shell scripts for syntax bugs and common pitfalls before running.', packages: { default: ['shellcheck'], dnf: ['ShellCheck'], yum: ['ShellCheck'], microdnf: ['ShellCheck'], xbps: ['ShellCheck'], slackpkg: null, emerge: ['dev-util/shellcheck'] } },
  { key: 'jq', name: 'jq', group: 'System', usedBy: 'Automations, Terminal', check: ['jq'], description: 'Parses, filters and transforms JSON in shell scripts and automations.', packages: { default: ['jq'], emerge: ['app-misc/jq'] } },
  { key: 'git', name: 'Git', group: 'System', usedBy: 'AI Agents, Terminal', check: ['git'], description: 'Version control used by AI agents and repository workflows.', packages: { default: ['git'], emerge: ['dev-vcs/git'] } },
  { key: 'ripgrep', name: 'ripgrep (rg)', group: 'System', usedBy: 'AI Agents, Terminal', check: ['rg'], description: 'Fast recursive text search used by AI agents.', packages: { default: ['ripgrep'], yum: null, microdnf: null, slackpkg: null, emerge: ['sys-apps/ripgrep'] } },
  {
    key: 'sendmail',
    name: 'Local mail agent (msmtp)',
    group: 'System',
    usedBy: 'Monitoring & Alerts',
    check: ['sendmail|/usr/sbin/sendmail'],
    description: 'Provides a local sendmail interface for server alert emails.',
    packages: { default: ['msmtp'], apt: ['msmtp-mta'], pacman: ['msmtp-mta'], zypper: ['msmtp-mta'], slackpkg: null, emerge: ['mail-mta/msmtp'] },
    after: 'command -v sendmail >/dev/null 2>&1 || [ -x /usr/sbin/sendmail ] || { m=$(command -v msmtp) && [ -n "$m" ] && ln -sf "$m" /usr/sbin/sendmail; } || true',
  },
  { key: 'zip', name: 'zip and unzip', group: 'System', usedBy: 'Files, Logs', check: ['zip', 'unzip'], description: 'Packs folders into .zip files and unpacks them.', packages: { default: ['zip', 'unzip'] } },
  { key: 'p7zip', name: '7-Zip (7z)', group: 'System', usedBy: 'Files, Backup & Recovery', check: ['7z|7za|7zz'], description: 'Creates and extracts .7z and multi-format archives.', packages: { default: ['7zip'], dnf: ['p7zip'], yum: ['p7zip'], microdnf: ['p7zip'], nix: ['p7zip'], slackpkg: null, emerge: ['app-arch/7zip'] } },
  { key: 'zstd', name: 'zstd', group: 'System', usedBy: 'Files, Backup & Recovery', check: ['zstd'], description: 'Fast, high-ratio Zstandard compression for archives and backups.', packages: { default: ['zstd'], emerge: ['app-arch/zstd'] } },
  { key: 'efibootmgr', name: 'efibootmgr', group: 'System', usedBy: 'Boot & Kernel', check: ['efibootmgr'], description: 'Reads and changes the boot order on UEFI machines.', packages: { default: ['efibootmgr'] } },
  { key: 'mokutil', name: 'mokutil', group: 'System', usedBy: 'Boot & Kernel', check: ['mokutil'], description: 'Checks UEFI Secure Boot state and Machine Owner Keys.', packages: { default: ['mokutil'], apk: null, slackpkg: null, emerge: ['sys-boot/mokutil'] } },
];

export const toolSpec = (key: string) => TOOLS.find((t) => t.key === key) ?? null;

/** Packages for this package manager: [] for a tool with its own installer, null when not carried. */
export function toolPackages(t: ToolSpec, pm: PackageManagerKey): string[] | null {
  const own = t.packages?.[pm];
  if (own !== undefined) return own;
  return t.script ? [] : (t.packages?.default ?? null);
}
