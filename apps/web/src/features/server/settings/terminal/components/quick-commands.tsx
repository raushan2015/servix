// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  Clock,
  Cpu,
  Database,
  FileText,
  Folder,
  Globe,
  HardDrive,
  Info,
  Layers,
  Network,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  Thermometer,
  Timer,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { t, tk } from '@/lib/i18n';

interface QuickCommand {
  id: string;
  name: string;
  cmd: string;
  icon: LucideIcon;
  color: string;
}

interface QuickCommandGroup {
  key: string;
  label: string;
  commands: QuickCommand[];
}

// Read-only one-click shortcuts grouped by subsystem.
const QUICK_COMMAND_GROUPS: QuickCommandGroup[] = [
  {
    key: 'system',
    label: tk('System'),
    commands: [
      { id: 'sys-status', name: tk('System Status'), cmd: 'hostnamectl && uname -a', icon: Activity, color: 'text-pink-400' },
      { id: 'sys-health', name: tk('Check System Health'), cmd: 'free -h && uptime && df -h /', icon: Activity, color: 'text-pink-400' },
      { id: 'sys-mem', name: tk('Memory Usage'), cmd: 'free -h', icon: Cpu, color: 'text-amber-400' },
      { id: 'sys-services', name: tk('Running Services'), cmd: 'systemctl list-units --type=service --state=running | head -30', icon: Box, color: 'text-blue-400' },
      { id: 'sys-uptime', name: tk('Uptime'), cmd: 'uptime -p', icon: Clock, color: 'text-emerald-400' },
      { id: 'sys-os', name: tk('OS Info'), cmd: 'cat /etc/os-release && uname -a', icon: Info, color: 'text-sky-400' },
      { id: 'sys-cpu', name: tk('CPU Info'), cmd: 'lscpu | head -20', icon: Cpu, color: 'text-amber-400' },
      { id: 'sys-top-cpu', name: tk('Top CPU Processes'), cmd: 'ps aux --sort=-%cpu | head -10', icon: Activity, color: 'text-rose-400' },
      { id: 'sys-top-mem', name: tk('Top Memory Processes'), cmd: 'ps aux --sort=-%mem | head -10', icon: Layers, color: 'text-orange-400' },
      { id: 'sys-users', name: tk('Logged In Users'), cmd: 'w', icon: Users, color: 'text-indigo-400' },
      { id: 'sys-logins', name: tk('Last Logins'), cmd: 'last -n 10', icon: Users, color: 'text-violet-400' },
      { id: 'sys-time', name: tk('Date and Timezone'), cmd: 'timedatectl', icon: Clock, color: 'text-cyan-400' },
      { id: 'sys-temp', name: tk('Temperature'), cmd: 'sensors', icon: Thermometer, color: 'text-orange-400' },
      { id: 'sys-reboot', name: tk('Reboot Required'), cmd: '[ -f /var/run/reboot-required ] && echo Yes || echo No', icon: RotateCcw, color: 'text-yellow-400' },
    ],
  },
  {
    key: 'disk',
    label: tk('Disk'),
    commands: [
      { id: 'disk-usage', name: tk('Disk Usage'), cmd: 'df -h', icon: HardDrive, color: 'text-emerald-400' },
      { id: 'disk-smart', name: tk('Check Disk Smart'), cmd: 'ls /dev/sd? /dev/nvme?n1 2>/dev/null && for d in /dev/sd? /dev/nvme?n1; do smartctl -H "$d" 2>/dev/null; done', icon: HardDrive, color: 'text-emerald-400' },
      { id: 'disk-blk', name: tk('Block Devices'), cmd: 'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT', icon: HardDrive, color: 'text-teal-400' },
      { id: 'disk-inode', name: tk('Inode Usage'), cmd: 'df -i', icon: Database, color: 'text-green-400' },
      { id: 'disk-mnt', name: tk('Mounted Filesystems'), cmd: 'findmnt --real', icon: Layers, color: 'text-lime-400' },
      { id: 'disk-var', name: tk('Largest Folders'), cmd: 'du -xh --max-depth=1 /var | sort -hr | head -10', icon: Folder, color: 'text-amber-400' },
    ],
  },
  {
    key: 'network',
    label: tk('Network'),
    commands: [
      { id: 'net-status', name: tk('Network Status'), cmd: 'ip -brief addr && ip route', icon: Network, color: 'text-purple-400' },
      { id: 'net-test', name: tk('Network Test'), cmd: 'ping -c 4 8.8.8.8', icon: Network, color: 'text-purple-400' },
      { id: 'net-ip', name: tk('IP Addresses'), cmd: 'ip -br addr', icon: Network, color: 'text-sky-400' },
      { id: 'net-route', name: tk('Routing Table'), cmd: 'ip route', icon: Network, color: 'text-indigo-400' },
      { id: 'net-ports', name: tk('Open Ports'), cmd: 'ss -tulpn', icon: Shield, color: 'text-cyan-400' },
      { id: 'net-summary', name: tk('Connection Summary'), cmd: 'ss -s', icon: Activity, color: 'text-violet-400' },
      { id: 'net-dns', name: tk('DNS Check'), cmd: 'dig +short google.com', icon: Globe, color: 'text-blue-400' },
      { id: 'net-public', name: tk('Public IP'), cmd: 'curl -s ifconfig.me', icon: Globe, color: 'text-teal-400' },
    ],
  },
  {
    key: 'docker',
    label: tk('Docker'),
    commands: [
      { id: 'dkr-ps', name: tk('Docker Containers'), cmd: 'docker ps', icon: Box, color: 'text-blue-400' },
      { id: 'dkr-all', name: tk('All Containers'), cmd: 'docker ps -a', icon: Box, color: 'text-sky-400' },
      { id: 'dkr-stats', name: tk('Container Stats'), cmd: 'docker stats --no-stream', icon: Activity, color: 'text-cyan-400' },
      { id: 'dkr-df', name: tk('Docker Disk Usage'), cmd: 'docker system df', icon: HardDrive, color: 'text-emerald-400' },
      { id: 'dkr-unhealthy', name: tk('Unhealthy Containers'), cmd: 'docker ps --filter health=unhealthy --filter status=restarting', icon: AlertTriangle, color: 'text-amber-400' },
      { id: 'dkr-images', name: tk('Docker Images'), cmd: 'docker images', icon: Layers, color: 'text-indigo-400' },
      { id: 'dkr-volumes', name: tk('Docker Volumes'), cmd: 'docker volume ls', icon: Database, color: 'text-purple-400' },
    ],
  },
  {
    key: 'logs-security',
    label: tk('Logs and Security'),
    commands: [
      { id: 'log-sys', name: tk('System Logs'), cmd: 'journalctl -xe -n 50 --no-pager', icon: RefreshCw, color: 'text-cyan-400' },
      { id: 'log-dmesg', name: tk('Kernel Errors'), cmd: 'dmesg --level=err,warn | tail -30', icon: AlertTriangle, color: 'text-rose-400' },
      { id: 'log-auth', name: tk('Failed Logins'), cmd: 'grep "Failed password" /var/log/auth.log | tail -20', icon: Shield, color: 'text-red-400' },
      { id: 'sec-cron', name: tk('Cron Jobs'), cmd: 'crontab -l', icon: Timer, color: 'text-amber-400' },
      { id: 'sec-ufw', name: tk('Firewall Status'), cmd: 'ufw status verbose', icon: Shield, color: 'text-emerald-400' },
    ],
  },
  {
    key: 'unraid',
    label: tk('Unraid'),
    commands: [
      { id: 'unraid-array', name: tk('Array Status'), cmd: 'cat /proc/mdstat', icon: Server, color: 'text-orange-400' },
      { id: 'unraid-syslog', name: tk('Syslog Tail'), cmd: 'tail -n 50 /var/log/syslog', icon: FileText, color: 'text-cyan-400' },
    ],
  },
];

const TOTAL_QUICK_COMMANDS = QUICK_COMMAND_GROUPS.reduce((sum, g) => sum + g.commands.length, 0);

export function QuickCommands({ onRunCommand }: { onRunCommand: (cmd: string) => void }) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();

  const visibleGroups = QUICK_COMMAND_GROUPS.map((group) => ({
    ...group,
    commands: group.commands.filter(
      (cmd) =>
        !term ||
        t(cmd.name).toLowerCase().includes(term) ||
        cmd.name.toLowerCase().includes(term) ||
        cmd.cmd.toLowerCase().includes(term) ||
        t(group.label).toLowerCase().includes(term),
    ),
  })).filter((group) => group.commands.length > 0);

  return (
    <div className="w-[260px] max-lg:w-full max-lg:max-h-[26rem] flex-shrink-0 flex flex-col bg-[#020a14] rounded-lg border border-line overflow-hidden">
      <div className="p-3 border-b border-line space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-white">{t('System Quick Commands')}</h3>
          <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] font-medium text-ink-3 tabular-nums">
            {TOTAL_QUICK_COMMANDS}
          </span>
        </div>
        <label className="flex items-center gap-1.5 rounded-md border border-line bg-black/40 px-2 py-1 focus-within:border-brand">
          <Search className="w-3.5 h-3.5 text-ink-3 flex-shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Filter commands...')}
            aria-label={t('Filter commands...')}
            className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-ink-3 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t('Clear search')}
              className="text-ink-3 hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </label>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {visibleGroups.map((group) => (
          <div key={group.key} className="space-y-1">
            <div className="px-2 pt-1 text-[10px] font-semibold uppercase tracking-wider text-ink-3">
              {t(group.label)}
            </div>
            {group.commands.map((cmd) => (
              <div
                key={cmd.id}
                title={cmd.cmd}
                className="group flex items-center justify-between gap-2 p-2 hover:bg-white/5 rounded-lg border border-transparent hover:border-line transition-all"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className={`p-1.5 rounded bg-white/5 flex-shrink-0 ${cmd.color}`}>
                    <cmd.icon className="w-3.5 h-3.5" />
                  </div>
                  <span className="truncate text-xs font-medium text-ink-1 group-hover:text-white transition-colors">
                    {t(cmd.name)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRunCommand(cmd.cmd)}
                  className="flex-shrink-0 px-2.5 py-1 text-xs font-medium text-brand hover:text-white bg-brand/10 hover:bg-brand rounded transition-colors"
                >
                  {t('Run')}
                </button>
              </div>
            ))}
          </div>
        ))}
        {visibleGroups.length === 0 && (
          <p className="py-6 text-center text-xs text-ink-3">{t('No matching commands.')}</p>
        )}
      </div>
    </div>
  );
}
