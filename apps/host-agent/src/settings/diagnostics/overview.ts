// Author: RAUSHAN KUMAR CHAUDHARY
import type { DiagnosticsOverview, DiagnosticLog, DiagnosticReport, StorageDiskHealth, HostHistory } from '@servix/types';
import { notFound } from '../../http.js';
import type { Overview } from '../../overview.js';
import type { History } from '../../history.js';
import { readLogs } from '../logs/read.js';
import { journalAvailable } from '../logs/journal.js';
import { findSource } from '../logs/sources.js';
import { listServices } from '../services/list.js';
import { smartReport } from '../../storage/smart.js';
import { hostCmd } from '../../host-cmd.js';
import { listReports, lastRun } from './checks.js';

const GB_BIN = (n: number) => (n / 1024 / 1024 / 1024).toFixed(1);
const GB_DEC = (n: number) => (n / 1_000_000_000).toFixed(1);

/** GET /v1/diagnostics — real host state; reports and "last run" come from actual runs. */
export async function getDiagnosticsOverview(overview: Overview, historyTracker: History): Promise<DiagnosticsOverview> {
  const [host, services, journalOk, sysSource] = await Promise.all([
    overview.build(),
    listServices(),
    journalAvailable(),
    findSource(null),
  ]);

  const history: HostHistory = historyTracker.window('1d');
  const sysLogs = await readLogs(sysSource, { limit: 10, level: 'warning', q: '', since: null, until: null }, journalOk);

  const logs: DiagnosticLog[] = sysLogs.entries.map((e, idx) => ({
    id: `log-${idx}`,
    time: e.at ? new Date(e.at).toLocaleString() : 'Unknown',
    level: e.level === 'error' || e.level === 'critical' ? 'ERROR' : e.level === 'warning' ? 'WARN' : 'INFO',
    component: e.service || 'system',
    message: e.message,
  }));

  const runningServices = services.filter((s: any) => s.state === 'running').length;
  const totalServices = services.length;
  const memTotal = host.memory.total;
  const memUsed = host.memory.used;
  const rootDisk = host.disks.find((d: any) => d.mountPoint === '/');
  const rootDiskUsed = rootDisk?.used ?? 0;
  const rootDiskSize = rootDisk?.capacity ?? rootDisk?.size ?? 1;

  const currentCpu = history.points[history.points.length - 1]?.cpu ?? 0;
  const lastPoint = history.points[history.points.length - 1];

  const storageHealth: StorageDiskHealth[] = await Promise.all(
    host.disks.map(async (d: any) => {
      let temp = 'N/A';
      let health: StorageDiskHealth['health'] = 'Good';
      try {
        const sr = await smartReport(d.name, false);
        temp = sr.temperatureC != null ? `${sr.temperatureC}°C` : 'N/A';
        // No verdict (smartctl missing, USB bridge, virtual disk) is not a failing drive.
        health = sr.passed == null ? 'Unknown' : sr.passed ? 'Good' : 'Critical';
      } catch {
        /* smartctl missing — N/A stays */
      }
      const type = d.kind === 'nvme' ? 'NVMe' : d.kind === 'ssd' ? 'SSD' : d.kind === 'usb' ? 'USB' : 'HDD';
      return { device: d.name, type, status: 'Online', temp, health };
    }),
  );

  // Docker is real when the CLI answers on this host.
  const docker = await hostCmd(['docker', 'version', '--format', '{{.Server.Version}}'], 8000);
  const dockerVersion = docker.code === 0 ? `Docker ${docker.out.trim()}` : 'Not installed';

  const mdstat = await hostCmd(['cat', '/proc/mdstat'], 5000);
  const raid = /^md\d/m.test(mdstat.out) ? mdstat.out.trim().split('\n').filter((l) => /^md/.test(l)).map((l) => (l.split(' :')[0] ?? '').trim()).filter(Boolean).join(', ') : 'None';

  // Reports and the "last diagnostic" line come from real runs only.
  const [reportsMeta, lastReport] = await Promise.all([listReports(), lastRun()]);
  const reports: DiagnosticReport[] = reportsMeta.slice(0, 10).map((r) => ({
    id: r.id,
    timestamp: new Date(r.at).toLocaleString('en-US'),
    type: r.type,
    status: r.ok ? 'Success' : 'Failed',
    size: r.sizeBytes > 1024 ? `${(r.sizeBytes / 1024).toFixed(1)} KB` : `${r.sizeBytes} B`,
    url: `report:${r.id}`,
  }));

  return {
    systemHealth: {
      status: host.health.some((h: any) => h.state === 'critical') ? 'Critical' : host.health.some((h: any) => h.state === 'warning') ? 'Warning' : 'Healthy',
      message: host.health.filter((h: any) => h.state === 'critical' || h.state === 'warning').map((h: any) => `${h.label}: ${h.value}`).join(', ') || 'No issues detected',
    },
    hardwareStatus: {
      status: storageHealth.some((s) => s.health === 'Critical') ? 'Critical' : 'Healthy',
      message: storageHealth.some((s) => s.health === 'Critical') ? 'See Storage Health below' : storageHealth.every((s) => s.health === 'Good') ? 'Disks, CPU and memory OK' : 'No drive reports a problem (SMART data is not available for every drive)',
    },
    serviceStatus: { status: services.some((s: any) => s.state === 'failed') ? 'Warning' : 'Healthy', running: runningServices, total: totalServices },
    lastDiagnostic: lastReport ? { timestamp: new Date(lastReport.at).toLocaleString('en-US'), result: lastReport.ok ? 'Completed successfully' : 'Completed with findings' } : { timestamp: '—', result: 'Never run' },
    systemInfo: {
      hostname: host.system.hostname,
      os: `${host.system.osName} ${host.system.osVersion}`,
      kernel: host.system.kernel,
      uptime: `${Math.floor(host.system.uptimeSeconds / 86400)} days, ${Math.floor((host.system.uptimeSeconds % 86400) / 3600)} hours`,
      cpu: host.cpu.model,
      memory: `${GB_BIN(memUsed)} GB / ${GB_BIN(memTotal)} GB (${Math.round((memUsed / memTotal) * 100)}%)`,
      loadAverage: `${host.cpu.load[0].toFixed(2)}, ${host.cpu.load[1].toFixed(2)}, ${host.cpu.load[2].toFixed(2)}`,
      rootFilesystem: rootDisk ? `${GB_DEC(rootDiskUsed)} GB / ${GB_DEC(rootDiskSize)} GB (${Math.round((rootDiskUsed / rootDiskSize) * 100)}%)` : 'Unknown',
      dockerVersion,
      virtualization: host.system.platform || 'Unknown',
      raid,
    },
    resourceUsage: {
      cpu: history.points.map((p: any) => p.cpu),
      memory: history.points.map((p: any) => p.mem),
      disk: history.points.map(() => (rootDisk ? Math.round((rootDiskUsed / rootDiskSize) * 100) : 0)),
      network: history.points.map((p: any) => (p.rx + p.tx) / 1024 / 1024),
      currentCpu: Math.round(currentCpu),
      currentMemory: parseFloat(GB_BIN(memUsed)),
      totalMemory: parseFloat(GB_BIN(memTotal)),
      currentDisk: rootDisk ? parseFloat(GB_DEC(rootDiskUsed)) : 0,
      totalDisk: rootDisk ? parseFloat(GB_DEC(rootDiskSize)) : 0,
      networkRx: parseFloat(((lastPoint?.rx ?? 0) / 1024 / 1024).toFixed(1)),
      networkTx: parseFloat(((lastPoint?.tx ?? 0) / 1024 / 1024).toFixed(1)),
    },
    storageHealth,
    logs,
    reports,
  };
}

/** Run every check, write one real report. */
export async function runAllDiagnostics() {
  const { TOOLS, saveReport } = await import('./checks.js');
  const results = [];
  for (const t of Object.values(TOOLS)) results.push(await t.run());
  const report = await saveReport('Full System', results);
  return { ok: report.ok, id: report.id, findings: report.findings.length };
}

/** One diagnostic tool, as its own real report. */
export async function runDiagnosticTool(tool: string) {
  const { TOOLS, saveReport } = await import('./checks.js');
  const t = TOOLS[tool];
  if (!t) throw notFound(`Diagnostic tool '${tool}'`);
  const result = await t.run();
  const report = await saveReport(t.label, [result]);
  return { ok: result.ok, id: report.id, findings: result.findings };
}
