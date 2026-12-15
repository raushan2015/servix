// Author: RAUSHAN KUMAR CHAUDHARY
import type { ContainerStats } from '../../docker/stats.js';
import type { VmStats } from '../../vm/stats.js';
import type { History } from '../../history.js';
import type { Sampler } from '../../sampler.js';
import type { MonitoringOverviewData, MonitoredService } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { alertSummary, loadConfig, readAlerts } from './state.js';
import { defaultMonitoredUnits, probeServices } from './services.js';
import { recentServices } from '../services/list.js';
import { maskSmtpUrl } from './smtp.js';

const fmtRate = (bytesPerSec: number) => {
  if (bytesPerSec >= 1024 ** 2) return `${(bytesPerSec / 1024 ** 2).toFixed(1)} MB/s`;
  if (bytesPerSec >= 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${Math.round(bytesPerSec)} B/s`;
};

/** Real monitored set: the user's choice, else enabled services that exist here. */
async function monitoredUnits(saved: string[]): Promise<string[]> {
  if (saved.length) return saved;
  const units = await defaultMonitoredUnits();
  return units.length ? units : ['systemd-journald'];
}

/** One line of `df -B1 /` on the host. */
async function rootDisk(): Promise<{ percent: number; text: string }> {
  const r = await hostCmd(['df', '-B1', '/'], 8000);
  const parts = r.out.trim().split('\n')[1]?.trim().split(/\s+/) ?? [];
  const total = Number(parts[1]) || 0;
  const used = Number(parts[2]) || 0;
  const gb = (n: number) => `${Math.round(n / 1024 ** 3)} GB`;
  return {
    percent: total ? Math.round((used / total) * 100) : 0,
    text: `${gb(used)} / ${gb(total)}`,
  };
}

/** Counts from whichever init system this host runs (systemd, OpenRC, SysV, rc scripts). */
async function serviceCounts(): Promise<{ running: number; total: number; failed: string[] }> {
  const all = await recentServices().catch(() => []);
  return { running: all.filter((s) => s.state === 'running').length, total: all.length, failed: all.filter((s) => s.state === 'failed').map((s) => s.name) };
}

async function containerCounts(containers: ContainerStats): Promise<{ running: number; total: number }> {
  const r = await hostCmd(['sh', '-c', 'command -v docker >/dev/null && { docker ps -q | wc -l; docker ps -aq | wc -l; } || echo 0'], 15_000);
  const [running = '0', total = '0'] = r.out.trim().split('\n');
  void containers;
  return { running: Number(running) || 0, total: Number(total) || 0 };
}

async function vmCounts(vms: VmStats): Promise<{ running: number; total: number }> {
  const r = await hostCmd(['sh', '-c', 'command -v virsh >/dev/null && { virsh list --state-running --name | grep -c . || true; virsh list --all --name | grep -c . || true; } || echo 0'], 15_000);
  const [running = '0', total = '0'] = r.out.trim().split('\n');
  void vms;
  return { running: Number(running) || 0, total: Number(total) || 0 };
}

/** GET /v1/monitoring — every number comes from the host: history, systemd, docker, libvirt. */
export async function monitoringOverview(history: History, sampler: Sampler, containers: ContainerStats, vms: VmStats): Promise<MonitoringOverviewData> {
  const [config, disk, services] = await Promise.all([loadConfig(), rootDisk(), serviceCounts()]);
  const counts = services;
  const [conts, vmList, monitored] = await Promise.all([containerCounts(containers), vmCounts(vms), monitoredUnits(config.services)]);
  const [probed, alerts, summary] = await Promise.all([probeServices(monitored), readAlerts(20), alertSummary()]);

  const points = history.window('1d').points;
  const last = points[points.length - 1];
  const cpu = Math.round(last?.cpu ?? 0);
  const mem = Math.round(last?.mem ?? 0);
  const memTotal = await hostCmd(['sh', '-c', "awk '/MemTotal/ {printf \"%.1f\", $2/1048576}' /proc/meminfo"], 5000);
  const memAvail = await hostCmd(['sh', '-c', "awk '/MemAvailable/ {printf \"%.1f\", $2/1048576}' /proc/meminfo"], 5000);
  const cores = (await import('node:os')).cpus().length;

  // Health: real conditions — failed units, full disks, loaded CPU.
  const failedUnits = services.failed;
  const healthState = failedUnits.length || cpu > 90 || disk.percent > 90 ? 'Warning' : 'Healthy';
  const healthMessage =
    failedUnits.length ? `${failedUnits.length} failed service(s): ${failedUnits.slice(0, 3).join(', ')}` : cpu > 90 ? `CPU at ${cpu}%` : disk.percent > 90 ? `Root filesystem ${disk.percent}% full` : `${counts.running} services running`;

  const byHour = new Map<string, { cpu: number[]; mem: number[]; disk: number[]; rx: number[]; tx: number[] }>();
  for (const p of points) {
    // Bucket by hour, keyed by the bucket's ISO start (the chart labels times from this).
    const d = new Date(p.t);
    const key = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()).toISOString();
    const b = byHour.get(key) ?? { cpu: [], mem: [], disk: [], rx: [], tx: [] };
    b.cpu.push(p.cpu);
    b.mem.push(p.mem);
    b.disk.push(p.disk ?? 0);
    b.rx.push(p.rx);
    b.tx.push(p.tx);
    byHour.set(key, b);
  }
  const hours = [...byHour.keys()].sort();
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
  const resourceUsage = hours.map((time) => ({ time, cpu: avg(byHour.get(time)!.cpu), memory: avg(byHour.get(time)!.mem), disk: avg(byHour.get(time)!.disk) }));
  const networkTraffic = hours.map((time) => ({
    time,
    // Mbps
    download: Math.round(((avg(byHour.get(time)!.rx) * 8) / 1e6) * 10) / 10,
    upload: Math.round(((avg(byHour.get(time)!.tx) * 8) / 1e6) * 10) / 10,
  }));

  return {
    summary: {
      health: { label: 'System Health', value: healthState, subtext: healthMessage },
      cpu: { label: 'CPU Usage', value: `${cpu}%`, subtext: `${cores} cores` },
      memory: { label: 'Memory Usage', value: `${mem}%`, subtext: `${(Number(memTotal.out) - Number(memAvail.out)).toFixed(1)} GB / ${Number(memTotal.out).toFixed(1)} GB` },
      disk: { label: 'Disk Usage', value: `${disk.percent}%`, subtext: disk.text },
      network: { label: 'Network I/O', value: fmtRate(sampler.rxRate), subtext: `↑ ${fmtRate(sampler.txRate)}  ↓ ${fmtRate(sampler.rxRate)}` },
      services: { label: 'Running Services', value: `${counts.running} / ${counts.total}`, subtext: '', progress: { current: counts.running, total: counts.total } },
      containers: { label: 'Active Containers', value: `${conts.running} / ${conts.total}`, subtext: '', progress: { current: conts.running, total: conts.total || 1 } },
      vms: { label: 'Active VMs', value: `${vmList.running} / ${vmList.total}`, subtext: '', progress: { current: vmList.running, total: vmList.total || 1 } },
    },
    charts: { resourceUsage, networkTraffic },
    services: probed,
    recentAlerts: alerts.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      severity: a.severity,
      time: new Date(a.time).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
    })),
    alertSummary: summary,
    // Never hand a stored SMTP password back to the page.
    notificationChannels: config.channels.map((c) => ({ ...c, details: maskSmtpUrl(c.details) })),
    alertRules: config.rules,
  };
}

export type { MonitoredService };
