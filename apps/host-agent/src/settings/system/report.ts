// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { systemInfo } from './info.js';

const SECTIONS: [string, string][] = [
  ['Operating system', 'cat /etc/os-release; echo; uname -a'],
  ['Uptime and load', 'uptime'],
  ['CPU', 'lscpu 2>/dev/null | head -n 20 || grep -m1 "model name" /proc/cpuinfo'],
  ['Memory', 'free -h'],
  ['Disks', 'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT 2>/dev/null; echo; df -hT -x tmpfs -x devtmpfs -x overlay 2>/dev/null || df -h'],
  ['Network', 'ip -br address 2>/dev/null || ifconfig; echo; ip route 2>/dev/null; echo; cat /etc/resolv.conf'],
  ['Listening ports', 'ss -tulpn 2>/dev/null | head -n 60 || netstat -tulpn 2>/dev/null | head -n 60'],
  ['Failed services', 'systemctl --failed --no-pager 2>/dev/null || rc-status --crashed 2>/dev/null || echo "(no service manager status)"'],
  ['Docker', 'docker ps -a --format "table {{.Names}}\\t{{.Image}}\\t{{.Status}}" 2>/dev/null || echo "(Docker not installed)"'],
  ['Kernel messages (errors)', 'dmesg --level=err,crit,alert,emerg 2>/dev/null | tail -n 40 || dmesg | tail -n 40'],
];

/** Plain-text system report (Generate Report). No secrets: no environment, no config file contents. */
export async function systemReport(): Promise<{ text: string; name: string }> {
  const info = await systemInfo();
  const now = new Date();
  const out = [
    `Servix system report — ${info.fqdn}`,
    `Generated ${now.toISOString()}`,
    '',
    `OS: ${info.osName}`,
    `Kernel: ${info.kernel} (${info.arch})`,
    `System: ${info.systemType}${info.virtualization ? ` (${info.virtualization})` : ''}, boot mode ${info.bootMode.toUpperCase()}`,
    `Uptime: ${Math.floor(info.uptimeSeconds / 86400)}d ${Math.floor((info.uptimeSeconds % 86400) / 3600)}h`,
    `Pending updates: ${info.updates.available ?? 'unknown'}${info.updates.security ? ` (${info.updates.security} security)` : ''}`,
  ];
  for (const [title, cmd] of SECTIONS) {
    const r = await hostCmd(['sh', '-c', cmd], 30_000);
    out.push('', `== ${title} ==`, (r.out || r.err).trim() || '(no output)');
  }
  return { text: `${out.join('\n')}\n`, name: `system-report-${info.hostname}-${now.toISOString().slice(0, 10)}.txt` };
}
