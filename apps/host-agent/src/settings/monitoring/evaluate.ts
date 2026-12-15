// Author: RAUSHAN KUMAR CHAUDHARY
import type { AlertRule } from '@servix/types';
import { cpuTemperature, readSensors } from '../../collectors/sensors.js';
import type { History } from '../../history.js';
import { hostCmd } from '../../host-cmd.js';
import { smartReport } from '../../storage/smart.js';
import { listDrives } from '../../storage/inventory.js';
import { listBackupJobs } from '../backup/jobs.js';
import { scanCertificates } from '../certificates/scan.js';
import { recentServices } from '../services/list.js';
import { notifyAll } from './notify.js';
import { appendAlert, loadConfig, newAlertId } from './state.js';

export interface AlertEngineDeps {
  history: History;
}

/** What a rule can watch. Numbers are compared with the rule's threshold; states fire while anything is wrong. */
export const METRICS = ['CPU', 'Memory', 'Swap', 'Load', 'Disk', 'Filesystem', 'Temperature', 'Certificate', 'Service', 'Container', 'Backup', 'SMART'] as const;
export type Metric = (typeof METRICS)[number];
const STATES = new Set<string>(['Service', 'Container', 'Backup', 'SMART']);

/** One reading: a number to compare, or the things that are wrong right now. */
export interface Reading {
  value: number | null;
  /** State metrics: what is wrong (failed services, exited containers, failed backup jobs, failing drives). */
  wrong?: string[];
  /** Where the number comes from, when it is one of several ("/mnt/data", "example.com"). */
  of?: string;
}

/** Does the reading break the rule? Pure (tested). */
export function breaks(rule: Pick<AlertRule, 'metric' | 'condition' | 'threshold'>, r: Reading | undefined): boolean {
  if (!r) return false;
  if (STATES.has(rule.metric)) {
    const wrong = r.wrong ?? [];
    // A service rule may name one service; every other state rule fires on anything wrong.
    return rule.metric === 'Service' && !['', 'Any', 'Down'].includes(rule.threshold.trim()) ? wrong.includes(rule.threshold.trim()) : wrong.length > 0;
  }
  const t = parseFloat(rule.threshold);
  if (r.value == null || !Number.isFinite(t)) return false;
  switch (rule.condition) {
    case '<':
      return r.value < t;
    case '<=':
      return r.value <= t;
    case '>=':
      return r.value >= t;
    case '=':
      return r.value === t;
    default:
      return r.value > t;
  }
}

/**
 * The fullest real file system in `df -P` output. Memory and image file
 * systems are left out here, not with df's -x, which BusyBox does not have.
 * Pure (tested).
 */
export function fullestFilesystem(df: string): Reading {
  let best: Reading = { value: null };
  for (const line of df.trim().split('\n').slice(1)) {
    const c = line.trim().split(/\s+/);
    const [source, mount] = [c[0] ?? '', c.slice(5).join(' ')];
    const pct = parseInt(c[4] ?? '', 10);
    if (!Number.isFinite(pct) || /^(tmpfs|devtmpfs|overlay|shm|none|udev|efivarfs|squashfs|\/dev\/loop\d+)$/.test(source) || /^\/(proc|sys|dev|run|snap)(\/|$)/.test(mount)) continue;
    if (best.value == null || pct > best.value) best = { value: pct, of: mount };
  }
  return best;
}

/** The sentence an alert carries. Pure (tested). */
export function describe(rule: Pick<AlertRule, 'metric' | 'condition' | 'threshold'>, r: Reading): string {
  const list = (r.wrong ?? []).slice(0, 3).join(', ') + ((r.wrong?.length ?? 0) > 3 ? '…' : '');
  const than = `${rule.condition === '<' || rule.condition === '<=' ? 'below' : rule.condition === '=' ? 'at' : 'above'} ${rule.threshold}`;
  switch (rule.metric as Metric) {
    case 'CPU':
      return `CPU usage is ${than} (${r.value}% now)`;
    case 'Memory':
      return `Memory usage is ${than} (${r.value}% now)`;
    case 'Swap':
      return `Swap usage is ${than} (${r.value}% now)`;
    case 'Load':
      return `The 1-minute load average is ${than} (${r.value} now)`;
    case 'Disk':
      return `The root file system is ${r.value}% full (${than})`;
    case 'Filesystem':
      return `${r.of ?? 'A file system'} is ${r.value}% full (${than})`;
    case 'Temperature':
      return `The CPU is at ${r.value}°C (${than})`;
    case 'Certificate':
      return `The certificate for ${r.of ?? 'a domain'} has ${r.value} days left (${than})`;
    case 'Service':
      return `Failed services: ${list}`;
    case 'Container':
      return `Exited containers: ${list}`;
    case 'Backup':
      return `Failed backup jobs: ${list}`;
    case 'SMART':
      return `Drives failing their SMART check: ${list}`;
  }
}

/**
 * Evaluates the persisted alert rules against real host state on every tick.
 * A rule fires when its condition has held for its duration; re-fires after a
 * cooldown. Fired alerts are appended to the host's alert log.
 */
export class AlertEngine {
  private readonly held = new Map<string, number>();
  private readonly lastFire = new Map<string, number>();
  /** Readings that are slow to take (a certificate scan, SMART) are kept for ten minutes. */
  private readonly slow = new Map<Metric, { at: number; reading: Reading }>();

  constructor(private readonly deps: AlertEngineDeps) {}

  /** Real state for the metrics the active rules use — nothing is read that no rule asks for. */
  private async collect(wanted: Set<string>): Promise<Map<string, Reading>> {
    const out = new Map<string, Reading>();
    const points = this.deps.history.window('1h').points;
    const last = points[points.length - 1];
    const num = (v: number | undefined | null): Reading => ({ value: v ?? null });
    const cached = async (m: Metric, read: () => Promise<Reading>) => {
      const hit = this.slow.get(m);
      if (hit && Date.now() - hit.at < 600_000) return out.set(m, hit.reading);
      const reading = await read().catch((): Reading => ({ value: null, wrong: [] }));
      this.slow.set(m, { at: Date.now(), reading });
      out.set(m, reading);
    };

    out.set('CPU', num(last?.cpu));
    out.set('Memory', num(last?.mem));
    out.set('Swap', num(last?.swap));
    out.set('Load', num(last?.load));
    out.set('Disk', num(last?.disk));
    if (wanted.has('Filesystem')) {
      out.set('Filesystem', fullestFilesystem((await hostCmd(['df', '-P', '-l'], 15_000)).out));
    }
    if (wanted.has('Temperature')) out.set('Temperature', num(cpuTemperature((await readSensors().catch(() => ({ temps: [], fans: [] }))).temps)));
    if (wanted.has('Service')) {
      // Failed services from whichever init system this host runs (systemd, OpenRC, SysV…).
      out.set('Service', { value: null, wrong: (await recentServices().catch(() => [])).filter((x) => x.state === 'failed').map((x) => x.name) });
    }
    if (wanted.has('Container')) {
      const r = await hostCmd(['sh', '-c', "command -v docker >/dev/null && docker ps -a --filter status=exited --format '{{.Names}}' 2>/dev/null"], 15_000);
      out.set('Container', { value: null, wrong: r.out.split('\n').map((s) => s.trim()).filter(Boolean) });
    }
    if (wanted.has('Backup')) out.set('Backup', { value: null, wrong: (await listBackupJobs().catch(() => [])).filter((j) => j.active && j.lastStatus === 'Failed').map((j) => j.name) });
    if (wanted.has('Certificate')) {
      await cached('Certificate', async () => {
        const soonest = (await scanCertificates()).sort((a, b) => Date.parse(a.validTo) - Date.parse(b.validTo))[0];
        // Days can be negative: an expired certificate is "below" every threshold.
        return soonest ? { value: Math.round((Date.parse(soonest.validTo) - Date.now()) / 86_400_000), of: soonest.name } : { value: null };
      });
    }
    if (wanted.has('SMART')) {
      await cached('SMART', async () => {
        const wrong: string[] = [];
        for (const d of await listDrives(false)) if ((await smartReport(d.name, false).catch(() => null))?.passed === false) wrong.push(d.path);
        return { value: null, wrong };
      });
    }
    return out;
  }

  /** One evaluation pass — called from the agent's sampling loop. */
  async tick(): Promise<void> {
    const { rules } = await loadConfig();
    const state = await this.collect(new Set(rules.filter((r) => r.active).map((r) => r.metric)));
    const now = Date.now();
    for (const rule of rules) {
      const reading = state.get(rule.metric);
      if (!rule.active || !reading || !breaks(rule, reading)) {
        this.held.delete(rule.id);
        continue;
      }
      const durationMs = Math.max(60_000, (parseInt(rule.duration, 10) || 1) * (/hour/.test(rule.duration) ? 3_600_000 : 60_000));
      const since = this.held.get(rule.id);
      if (since == null) {
        this.held.set(rule.id, now);
        continue;
      }
      const lastFire = this.lastFire.get(rule.id) ?? 0;
      if (now - since >= durationMs && now - lastFire >= Math.max(durationMs, 10 * 60_000)) {
        this.lastFire.set(rule.id, now);
        const critical = ['Service', 'Container', 'SMART', 'CPU', 'Temperature'].includes(rule.metric) || (rule.metric === 'Certificate' && (reading.value ?? 1) <= 0);
        const alert = { id: newAlertId(), ruleId: rule.id, title: rule.ruleName, description: describe(rule, reading), time: new Date().toISOString(), severity: (critical ? 'Critical' : 'Warning') as 'Warning' | 'Critical' };
        await appendAlert(alert).catch(() => undefined);
        // Tell the configured channels (email, Slack, Discord, Telegram, push, webhooks).
        void notifyAll(alert);
      }
    }
  }
}
