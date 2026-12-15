// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { smartReport } from '../../storage/smart.js';
import { listDrives } from '../../storage/inventory.js';
import { readFile, readdir, mkdir, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { env } from '../../env.js';
import { recentServices } from '../services/list.js';

export interface Finding {
  item: string;
  status: 'ok' | 'warn' | 'fail';
  detail: string;
}

export interface ToolResult {
  tool: string;
  ok: boolean;
  findings: Finding[];
}

/** Failed services, from whichever init system this host runs. */
const failedUnits = async (): Promise<string[]> => (await recentServices().catch(() => [])).filter((s) => s.state === 'failed').map((s) => s.name);

const load = async (): Promise<[number, number, number]> => {
  const r = await hostCmd(['sh', '-c', 'cat /proc/loadavg'], 5000);
  const f = r.out.trim().split(/\s+/).map(Number);
  return [f[0] || 0, f[1] || 0, f[2] || 0];
};

const cores = async (): Promise<number> => (await import('node:os')).cpus().length;

/** System Health Check — failed units, load, memory pressure. */
export async function systemCheck(): Promise<ToolResult> {
  const findings: Finding[] = [];
  const failed = await failedUnits();
  findings.push(failed.length ? { item: 'Failed services', status: 'warn', detail: failed.slice(0, 8).join(', ') } : { item: 'Failed services', status: 'ok', detail: 'None' });
  const [l1, l5, l15] = await load();
  const n = (await import('node:os')).cpus().length;
  findings.push(l1 > n ? { item: 'Load average', status: 'warn', detail: `${l1.toFixed(2)}, ${l5.toFixed(2)}, ${l15.toFixed(2)} — above ${n} cores` } : { item: 'Load average', status: 'ok', detail: `${l1.toFixed(2)}, ${l5.toFixed(2)}, ${l15.toFixed(2)}` });
  const mem = await hostCmd(['sh', '-c', "awk '/MemTotal|MemAvailable/ {print $2}' /proc/meminfo"], 5000);
  const values = mem.out.trim().split('\n').map(Number);
  const total = values[0] || 0;
  const avail = values[1] ?? 0;
  if (total && avail / total < 0.05) findings.push({ item: 'Free memory', status: 'warn', detail: `Only ${Math.round(avail / 1024)} MiB of ${Math.round(total / 1024)} MiB free` });
  else findings.push({ item: 'Free memory', status: 'ok', detail: `${Math.round(avail / 1024)} MiB of ${Math.round(total / 1024)} MiB available` });
  return { tool: 'System Health Check', ok: findings.every((f) => f.status === 'ok'), findings };
}

/** Hardware Test — SMART per disk, kernel hardware-error mentions, temperatures. */
export async function hardwareCheck(): Promise<ToolResult> {
  const findings: Finding[] = [];
  try {
    const drives = await listDrives(false);
    for (const d of drives.filter((x) => x.kind === 'hdd' || x.kind === 'ssd' || x.kind === 'nvme' || x.kind === 'usb')) {
      try {
        const sr = await smartReport(d.name, false);
        findings.push(sr.passed ? { item: `Disk ${d.name}`, status: 'ok', detail: `${d.model ?? d.name}: SMART passed${sr.temperatureC != null ? ` (${sr.temperatureC}°C)` : ''}` } : { item: `Disk ${d.name}`, status: 'fail', detail: `${d.model ?? d.name}: SMART reported a problem` });
      } catch {
        findings.push({ item: `Disk ${d.name}`, status: 'warn', detail: `${d.model ?? d.name}: SMART not readable (smartctl missing or no permission)` });
      }
    }
  } catch {
    findings.push({ item: 'Disk inventory', status: 'warn', detail: 'Could not list disks' });
  }
  const mce = await hostCmd(['journalctl', '-k', '-b', '--no-pager', '-g', 'Hardware Error|MCE|EDAC', '-n', '5'], 10_000);
  if (mce.code === 0 && mce.out.trim()) findings.push({ item: 'Kernel hardware errors (this boot)', status: 'warn', detail: mce.out.trim().split('\n').slice(0, 3).join(' | ') });
  else findings.push({ item: 'Kernel hardware errors (this boot)', status: 'ok', detail: 'None recorded' });
  return { tool: 'Hardware Test', ok: findings.every((f) => f.status === 'ok'), findings };
}

/** Network Test — default gateway reachability, DNS resolution, external connectivity. */
export async function networkCheck(): Promise<ToolResult> {
  const findings: Finding[] = [];
  // Default gateway from /proc/net/route.
  const route = await hostCmd(['sh', '-c', "awk '$2==\"00000000\" {gw=$3; exit} END {print gw}' /proc/net/route"], 5000);
  const hex = route.out.trim();
  if (hex) {
    const ip = hex.match(/../g)?.reverse().map((b) => parseInt(b, 16)).join('.');
    if (ip) {
      const ping = await hostCmd(['ping', '-c', '3', '-W', '2', ip], 15_000);
      findings.push(ping.code === 0 ? { item: `Gateway ${ip}`, status: 'ok', detail: `${/(\d+)% packet loss/.exec(ping.out)?.[1] ?? '0'}% packet loss` } : { item: `Gateway ${ip}`, status: 'fail', detail: 'No response to ping' });
    }
  } else findings.push({ item: 'Default gateway', status: 'warn', detail: 'No default route found' });

  const dns = await hostCmd(['getent', 'hosts', 'ubuntu.com'], 10_000);
  findings.push(dns.code === 0 ? { item: 'DNS resolution', status: 'ok', detail: `ubuntu.com → ${dns.out.trim().split(/\s+/)[0]}` } : { item: 'DNS resolution', status: 'fail', detail: 'Could not resolve ubuntu.com' });

  const ext = await hostCmd(['sh', '-c', 'exec 3<>/dev/tcp/1.1.1.1/80 && echo ok'], 10_000);
  findings.push(ext.out.trim() === 'ok' ? { item: 'External connectivity', status: 'ok', detail: 'TCP connect to 1.1.1.1:80 succeeded' } : { item: 'External connectivity', status: 'warn', detail: 'Could not open TCP to 1.1.1.1:80' });
  return { tool: 'Network Test', ok: findings.every((f) => f.status === 'ok'), findings };
}

/** Storage Test — SMART, RAID arrays, a real write test on the root filesystem (/tmp). */
export async function storageCheck(): Promise<ToolResult> {
  const findings: Finding[] = [];
  const md = await hostCmd(['cat', '/proc/mdstat'], 5000);
  if (/^md\d/m.test(md.out)) {
    const lines = md.out.trim().split('\n').filter((l) => /^md/.test(l));
    findings.push({ item: 'RAID arrays', status: /\(F\)/.test(md.out) ? 'warn' : 'ok', detail: lines.map((l) => (l.split(' :')[0] ?? '').trim() + (l.includes('(F)') ? ' (degraded)' : '')).filter(Boolean).join(', ') || 'Present' });
  } else findings.push({ item: 'RAID arrays', status: 'ok', detail: 'None (single-disk system)' });

  const df = await hostCmd(['df', '-B1', '/'], 5000);
  const parts = df.out.trim().split('\n')[1]?.trim().split(/\s+/) ?? [];
  const total = Number(parts[1]) || 0;
  const used = Number(parts[2]) || 0;
  const pct = total ? Math.round((used / total) * 100) : 0;
  findings.push(pct > 90 ? { item: 'Root filesystem', status: 'warn', detail: `${pct}% full` } : { item: 'Root filesystem', status: 'ok', detail: `${pct}% full` });

  // Real sequential write test: 64 MiB to /tmp, then remove it.
  const dd = await hostCmd(['sh', '-c', 'f=/tmp/servix-diag-$$.img; t0=$(date +%s%N); dd if=/dev/zero of="$f" bs=1M count=64 2>/dev/null; t1=$(date +%s%N); sz=$(stat -c%s "$f"); rm -f "$f"; awk -v s=$sz -v a=$t0 -v b=$t1 "BEGIN {printf \"%.0f\", s/1048576/((b-a)/1000000000)}"'], 30_000);
  const mbps = Number(dd.out.trim());
  findings.push(Number.isFinite(mbps) && mbps > 0 ? { item: 'Sequential write speed (/tmp)', status: 'ok', detail: `${mbps} MB/s` } : { item: 'Sequential write speed (/tmp)', status: 'warn', detail: 'Could not measure' });
  return { tool: 'Storage Test', ok: findings.every((f) => f.status === 'ok'), findings };
}

/** Service Test — the enabled key services on this host. */
export async function serviceCheck(): Promise<ToolResult> {
  const findings: Finding[] = [];
  const failed = await failedUnits();
  findings.push(failed.length ? { item: 'Failed units', status: 'fail', detail: failed.slice(0, 8).join(', ') } : { item: 'Failed units', status: 'ok', detail: 'None' });
  const candidates = ['ssh', 'sshd', 'docker', 'cron', 'crond', 'systemd-journald', 'tailscaled', 'smbd'];
  const all = await recentServices().catch(() => []);
  for (const c of candidates) {
    const s = all.find((x) => x.name === c);
    // Only services meant to run: a disabled, stopped service is not a finding.
    if (!s || (s.state !== 'running' && s.startup === 'disabled')) continue;
    // ssh/sshd and cron/crond are two names for one daemon: report the one that runs.
    const twin = { sshd: 'ssh', ssh: 'sshd', crond: 'cron', cron: 'crond' }[c];
    if (s.state !== 'running' && twin && all.some((x) => x.name === twin && x.state === 'running')) continue;
    findings.push(s.state === 'running' ? { item: c, status: 'ok', detail: 'running' } : { item: c, status: s.state === 'failed' ? 'fail' : 'warn', detail: s.state });
  }
  return { tool: 'Service Test', ok: findings.every((f) => f.status === 'ok'), findings };
}

/** Performance Test — a real CPU loop benchmark and the storage write speed. */
export async function performanceCheck(): Promise<ToolResult> {
  const findings: Finding[] = [];
  const cpu = await hostCmd(['sh', '-c', 'command -v openssl >/dev/null && openssl speed -elapsed -seconds 3 aes-256-cbc 2>/dev/null | tail -1 | awk "{print \$7}"'], 20_000);
  const kps = Number(cpu.out.trim());
  findings.push(Number.isFinite(kps) && kps > 0 ? { item: 'CPU (openssl aes-256-cbc)', status: 'ok', detail: `${Math.round(kps / 1000)}k bytes/s` } : { item: 'CPU benchmark', status: 'warn', detail: 'openssl missing — skipped' });

  const dd = await hostCmd(['sh', '-c', 'f=/tmp/servix-perf-$$.img; t0=$(date +%s%N); dd if=/dev/zero of="$f" bs=1M count=128 oflag=direct 2>/dev/null || dd if=/dev/zero of="$f" bs=1M count=128 2>/dev/null; t1=$(date +%s%N); sz=$(stat -c%s "$f"); rm -f "$f"; awk -v s=$sz -v a=$t0 -v b=$t1 "BEGIN {printf \"%.0f\", s/1048576/((b-a)/1000000000)}"'], 30_000);
  const mbps = Number(dd.out.trim());
  findings.push(Number.isFinite(mbps) && mbps > 0 ? { item: 'Disk write speed', status: 'ok', detail: `${mbps} MB/s` } : { item: 'Disk write speed', status: 'warn', detail: 'Could not measure' });
  return { tool: 'Performance Test', ok: true, findings };
}

export const TOOLS: Record<string, { label: string; run: () => Promise<ToolResult> }> = {
  system: { label: 'System Health Check', run: systemCheck },
  hardware: { label: 'Hardware Test', run: hardwareCheck },
  network: { label: 'Network Test', run: networkCheck },
  storage: { label: 'Storage Test', run: storageCheck },
  service: { label: 'Service Test', run: serviceCheck },
  performance: { label: 'Performance Test', run: performanceCheck },
};

// ── Report store ─────────────────────────────────────────────────────────────

export interface StoredReport {
  id: string;
  at: string;
  type: string;
  ok: boolean;
  findings: Finding[];
}

const REPORTS_DIR = () => join(env.stateDir, 'reports');

export async function saveReport(type: string, results: ToolResult[]): Promise<StoredReport> {
  const report: StoredReport = { id: randomUUID(), at: new Date().toISOString(), type, ok: results.every((r) => r.ok), findings: results.flatMap((r) => r.findings.map((f) => ({ ...f, item: `${r.tool}: ${f.item}` }))) };
  await mkdir(REPORTS_DIR(), { recursive: true });
  await writeFile(join(REPORTS_DIR(), `${report.id}.json`), JSON.stringify(report, null, 2));
  return report;
}

/** Newest report summaries, with real sizes from disk. */
export async function listReports(): Promise<{ id: string; at: string; type: string; ok: boolean; sizeBytes: number }[]> {
  let names: string[] = [];
  try {
    names = await readdir(REPORTS_DIR());
  } catch {
    return [];
  }
  const out: { id: string; at: string; type: string; ok: boolean; sizeBytes: number }[] = [];
  for (const name of names.filter((n) => n.endsWith('.json'))) {
    try {
      const s = await stat(join(REPORTS_DIR(), name));
      const text = await readFile(join(REPORTS_DIR(), name), 'utf8');
      const r = JSON.parse(text) as StoredReport;
      out.push({ id: r.id, at: r.at, type: r.type, ok: r.ok, sizeBytes: s.size });
    } catch {
      /* skip unreadable */
    }
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export async function readReport(id: string): Promise<StoredReport> {
  const text = await readFile(join(REPORTS_DIR(), `${id.replace(/[^a-f0-9-]/gi, '')}.json`), 'utf8');
  return JSON.parse(text) as StoredReport;
}

export const lastRun = async (): Promise<StoredReport | null> => {
  const all = await listReports();
  if (!all.length) return null;
  return readReport(all[0]!.id).catch(() => null);
};
