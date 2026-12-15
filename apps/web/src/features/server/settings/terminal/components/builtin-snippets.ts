// Author: RAUSHAN KUMAR CHAUDHARY
import { tk } from '@/lib/i18n';

/**
 * The commands every server needs, always there under Settings › Terminal › Snippets (they cannot be deleted; the
 * person's own snippets sit beside them). A part in <angle brackets> is filled in first: such a command goes into the
 * terminal's input line instead of being run.
 */
export interface BuiltinSnippet {
  name: string;
  command: string;
}
export interface SnippetGroup {
  key: string;
  label: string;
  snippets: BuiltinSnippet[];
}

export const BUILTIN_SNIPPETS: SnippetGroup[] = [
  {
    key: 'docker',
    label: tk('Docker'),
    snippets: [
      { name: tk('Running containers'), command: 'docker ps' },
      { name: tk('All containers'), command: 'docker ps -a' },
      { name: tk('Live resource use'), command: 'docker stats --no-stream' },
      { name: tk('Images'), command: 'docker images' },
      { name: tk('Disk used by Docker'), command: 'docker system df' },
      { name: tk('Logs of a container'), command: 'docker logs --tail 200 <container>' },
      { name: tk('Follow the logs of a container'), command: 'docker logs -f --tail 100 <container>' },
      { name: tk('Shell in a container'), command: 'docker exec -it <container> sh' },
      { name: tk('Restart a container'), command: 'docker restart <container>' },
      { name: tk('Stop a container'), command: 'docker stop <container>' },
      { name: tk('Start a container'), command: 'docker start <container>' },
      { name: tk('Remove a container'), command: 'docker rm -f <container>' },
      { name: tk('Inspect a container'), command: 'docker inspect <container>' },
      { name: tk('Pull an image'), command: 'docker pull <image>' },
      { name: tk('Networks'), command: 'docker network ls' },
      { name: tk('Volumes'), command: 'docker volume ls' },
      { name: tk('Remove stopped containers and unused images'), command: 'docker system prune -f' },
      { name: tk('Remove unused images, also tagged ones'), command: 'docker image prune -a -f' },
      { name: tk('Compose: start the stack in this folder'), command: 'docker compose up -d' },
      { name: tk('Compose: stop the stack in this folder'), command: 'docker compose down' },
      { name: tk('Compose: pull newer images and restart'), command: 'docker compose pull && docker compose up -d' },
      { name: tk('Compose: logs of the stack'), command: 'docker compose logs -f --tail 100' },
    ],
  },
  {
    key: 'tmux',
    label: tk('tmux'),
    snippets: [
      { name: tk('List sessions'), command: 'tmux ls' },
      { name: tk('New session'), command: 'tmux new -s <name>' },
      { name: tk('Attach to a session'), command: 'tmux attach -t <name>' },
      { name: tk('Detach from this session (Ctrl+B, then D)'), command: 'tmux detach' },
      { name: tk('Rename this session'), command: 'tmux rename-session <new-name>' },
      { name: tk('New window in this session'), command: 'tmux new-window' },
      { name: tk('Split this window side by side'), command: 'tmux split-window -h' },
      { name: tk('End a session'), command: 'tmux kill-session -t <name>' },
      { name: tk('End every session'), command: 'tmux kill-server' },
    ],
  },
  {
    key: 'services',
    label: tk('Services'),
    snippets: [
      { name: tk('Running services'), command: 'systemctl list-units --type=service --state=running --no-pager' },
      { name: tk('Failed services'), command: 'systemctl --failed --no-pager' },
      { name: tk('Status of a service'), command: 'systemctl status <service> --no-pager' },
      { name: tk('Start a service'), command: 'systemctl start <service>' },
      { name: tk('Stop a service'), command: 'systemctl stop <service>' },
      { name: tk('Restart a service'), command: 'systemctl restart <service>' },
      { name: tk('Reload a service'), command: 'systemctl reload <service>' },
      { name: tk('Start a service and at every boot'), command: 'systemctl enable --now <service>' },
      { name: tk('Stop a service and not at boot'), command: 'systemctl disable --now <service>' },
      { name: tk('Logs of a service'), command: 'journalctl -u <service> -n 100 --no-pager' },
      { name: tk('Follow the logs of a service'), command: 'journalctl -u <service> -f' },
      { name: tk('Read changed unit files again'), command: 'systemctl daemon-reload' },
      { name: tk('Services that start at boot'), command: 'systemctl list-unit-files --type=service --state=enabled --no-pager' },
    ],
  },
  {
    key: 'system',
    label: tk('System'),
    snippets: [
      { name: tk('Uptime and load'), command: 'uptime' },
      { name: tk('Operating system'), command: 'cat /etc/os-release' },
      { name: tk('Host name and kernel'), command: 'hostnamectl 2>/dev/null || uname -a' },
      { name: tk('Processor'), command: 'lscpu' },
      { name: tk('Processes using the most CPU'), command: 'ps aux --sort=-%cpu | head -15' },
      { name: tk('Processes using the most memory'), command: 'ps aux --sort=-%mem | head -15' },
      { name: tk('Find a process'), command: 'pgrep -af <name>' },
      { name: tk('Stop a process'), command: 'kill <pid>' },
      { name: tk('Force a process to stop'), command: 'kill -9 <pid>' },
      { name: tk('Date, time zone and clock sync'), command: 'timedatectl' },
      { name: tk('Last restarts'), command: 'last -x reboot | head' },
      { name: tk('Restart the server'), command: 'systemctl reboot' },
      { name: tk('Switch the server off'), command: 'systemctl poweroff' },
    ],
  },
  {
    key: 'disk',
    label: tk('Disks & files'),
    snippets: [
      { name: tk('Free space'), command: 'df -h' },
      { name: tk('Free inodes'), command: 'df -i' },
      { name: tk('Disks and partitions'), command: 'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT' },
      { name: tk('Mounted file systems'), command: 'findmnt --real' },
      { name: tk('Size of each folder here'), command: 'du -sh -- * 2>/dev/null | sort -h' },
      { name: tk('Files larger than 500 MB'), command: 'find / -xdev -type f -size +500M -exec ls -lh {} + 2>/dev/null' },
      { name: tk('Health of a disk'), command: 'smartctl -H <disk>' },
      { name: tk('Pack a folder'), command: 'tar -czf <archive>.tar.gz <folder>' },
      { name: tk('Unpack an archive'), command: 'tar -xzf <archive>.tar.gz' },
    ],
  },
  {
    key: 'memory',
    label: tk('Memory'),
    snippets: [
      { name: tk('Memory use'), command: 'free -h' },
      { name: tk('Swap'), command: 'swapon --show' },
      { name: tk('Memory and CPU every second'), command: 'vmstat 1 5' },
    ],
  },
  {
    key: 'network',
    label: tk('Network'),
    snippets: [
      { name: tk('Addresses'), command: 'ip -brief address' },
      { name: tk('Routes'), command: 'ip route' },
      { name: tk('Listening ports'), command: 'ss -tulpn' },
      { name: tk('Open connections'), command: 'ss -tunp' },
      { name: tk('Who uses a port'), command: 'ss -tulpn | grep :<port>' },
      { name: tk('DNS servers'), command: 'resolvectl status 2>/dev/null || cat /etc/resolv.conf' },
      { name: tk('Look up a name'), command: 'getent hosts <domain>' },
      { name: tk('Reach a host'), command: 'ping -c 4 <host>' },
      { name: tk('Path to a host'), command: 'tracepath <host>' },
      { name: tk('Answer of a web address'), command: 'curl -sI <url>' },
    ],
  },
  {
    key: 'logs',
    label: tk('Logs'),
    snippets: [
      { name: tk('Errors since the last boot'), command: 'journalctl -p err -b --no-pager | tail -50' },
      { name: tk('Last system messages'), command: 'journalctl -n 100 --no-pager' },
      { name: tk('Follow the system log'), command: 'journalctl -f' },
      { name: tk('Kernel messages'), command: 'dmesg -T | tail -50' },
      { name: tk('Failed sign-ins over SSH'), command: "journalctl -u ssh -u sshd --no-pager | grep -i 'failed password' | tail -30" },
      { name: tk('Size of the system log'), command: 'journalctl --disk-usage' },
      { name: tk('Shrink the system log to 500 MB'), command: 'journalctl --vacuum-size=500M' },
    ],
  },
  {
    key: 'packages',
    label: tk('Packages'),
    snippets: [
      { name: tk('Debian / Ubuntu: what can be updated'), command: 'apt update && apt list --upgradable' },
      { name: tk('Debian / Ubuntu: update everything'), command: 'apt update && apt upgrade -y' },
      { name: tk('Debian / Ubuntu: install a package'), command: 'apt install -y <package>' },
      { name: tk('Fedora / RHEL: what can be updated'), command: 'dnf check-update' },
      { name: tk('Fedora / RHEL: update everything'), command: 'dnf upgrade -y' },
      { name: tk('Fedora / RHEL: install a package'), command: 'dnf install -y <package>' },
      { name: tk('Arch: update everything'), command: 'pacman -Syu --noconfirm' },
      { name: tk('openSUSE: update everything'), command: 'zypper --non-interactive update' },
      { name: tk('Alpine: update everything'), command: 'apk update && apk upgrade' },
    ],
  },
  {
    key: 'users',
    label: tk('Users'),
    snippets: [
      { name: tk('Who is signed in'), command: 'who' },
      { name: tk('Last sign-ins'), command: 'last -n 20' },
      { name: tk('Accounts that may use sudo'), command: 'getent group sudo wheel' },
      { name: tk('Add a user'), command: 'adduser <name>' },
      { name: tk('Set a password'), command: 'passwd <name>' },
    ],
  },
  {
    key: 'firewall',
    label: tk('Firewall'),
    snippets: [
      { name: tk('ufw: rules'), command: 'ufw status verbose' },
      { name: tk('ufw: open a port'), command: 'ufw allow <port>/tcp' },
      { name: tk('firewalld: rules'), command: 'firewall-cmd --list-all' },
      { name: tk('firewalld: open a port'), command: 'firewall-cmd --permanent --add-port=<port>/tcp && firewall-cmd --reload' },
      { name: tk('nftables: every rule'), command: 'nft list ruleset' },
      { name: tk('Fail2ban: banned addresses'), command: 'fail2ban-client status sshd' },
    ],
  },
  {
    key: 'servix',
    label: tk('Servix'),
    snippets: [
      { name: tk('State of Servix'), command: 'servix status' },
      { name: tk('Follow the logs of Servix'), command: 'servix logs -f' },
      { name: tk('Update Servix'), command: 'servix update' },
      { name: tk("Copy Servix's database now"), command: 'servix backup' },
      { name: tk('Restart Servix'), command: 'servix restart' },
    ],
  },
];
