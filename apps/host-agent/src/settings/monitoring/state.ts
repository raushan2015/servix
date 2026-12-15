// Author: RAUSHAN KUMAR CHAUDHARY
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AlertRule, NotificationChannel, RecentAlert } from '@servix/types';
import { env } from '../../env.js';

export interface MonitoringConfig {
  /** Alert rules the engine evaluates against real host samples. */
  rules: AlertRule[];
  /** Notification channels the admin configured (webhook URLs, SMTP target…). */
  channels: NotificationChannel[];
  /** systemd/other units the Monitored Services table watches. */
  services: string[];
}

export interface StoredAlert extends RecentAlert {
  ruleId: string;
}

const CONFIG_FILE = () => join(env.stateDir, 'monitoring.json');
const ALERTS_FILE = () => join(env.stateDir, 'alerts.jsonl');
const DAY_MS = 86_400_000;

/** Sensible default rules — evaluated against real samples, not mocked numbers. */
const DEFAULT_RULES: AlertRule[] = [
  { id: 'cpu-high', ruleName: 'High CPU Usage', metric: 'CPU', condition: '>', threshold: '80%', duration: '5 min', active: true },
  { id: 'memory-high', ruleName: 'High Memory Usage', metric: 'Memory', condition: '>', threshold: '85%', duration: '5 min', active: true },
  { id: 'disk-high', ruleName: 'High Disk Usage', metric: 'Disk', condition: '>', threshold: '85%', duration: '5 min', active: true },
  { id: 'service-down', ruleName: 'Service Down', metric: 'Service', condition: '=', threshold: 'Down', duration: '1 min', active: true },
  { id: 'container-exited', ruleName: 'Container Exited', metric: 'Container', condition: '=', threshold: 'Exited', duration: '1 min', active: true },
];

let config: MonitoringConfig | null = null;

export async function loadConfig(): Promise<MonitoringConfig> {
  if (config) return config;
  try {
    config = JSON.parse(await readFile(CONFIG_FILE(), 'utf8')) as MonitoringConfig;
  } catch {
    config = { rules: DEFAULT_RULES, channels: [], services: [] };
  }
  // Rules and channels saved without an id (an older bug) shared the id "" and could not be deleted.
  for (const r of config.rules ?? []) if (!r.id) r.id = `rule-${randomUUID().slice(0, 8)}`;
  for (const c of config.channels ?? []) if (!c.id) c.id = `ch-${randomUUID().slice(0, 8)}`;
  return config;
}

export async function saveConfig(c: MonitoringConfig): Promise<void> {
  config = c;
  await mkdir(env.stateDir, { recursive: true });
  await writeFile(`${CONFIG_FILE()}.tmp`, JSON.stringify(c, null, 2));
  await rename();
}

async function rename() {
  const { rename: mv } = await import('node:fs/promises');
  await mv(`${CONFIG_FILE()}.tmp`, CONFIG_FILE());
}

export async function appendAlert(a: StoredAlert): Promise<void> {
  await mkdir(env.stateDir, { recursive: true });
  await appendFile(ALERTS_FILE(), `${JSON.stringify(a)}\n`);
}

/** Newest-first alerts from the log (a week kept in memory, file kept whole). */
export async function readAlerts(limit = 100, sinceMs = 7 * DAY_MS): Promise<StoredAlert[]> {
  let text = '';
  try {
    text = await readFile(ALERTS_FILE(), 'utf8');
  } catch {
    return [];
  }
  const cutoff = Date.now() - sinceMs;
  const out: StoredAlert[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const a = JSON.parse(line) as StoredAlert;
      if (Date.parse(a.time) >= cutoff) out.push(a);
    } catch {
      /* skip malformed line */
    }
  }
  return out.sort((a, b) => Date.parse(b.time) - Date.parse(a.time)).slice(0, limit);
}

/** Counts by severity over the last week — the Alert Summary panel. */
export async function alertSummary(): Promise<{ critical: number; warning: number; info: number; success: number }> {
  const alerts = await readAlerts(500);
  const sum = { critical: 0, warning: 0, info: 0, success: 0 };
  for (const a of alerts) {
    const key = a.severity.toLowerCase() as 'critical' | 'warning' | 'info' | 'success';
    if (key in sum) sum[key]++;
  }
  return sum;
}

export const newAlertId = () => randomUUID().slice(0, 12);
