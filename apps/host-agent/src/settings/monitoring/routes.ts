// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import type { Routes } from '../../http.js';
import type { History } from '../../history.js';
import type { Sampler } from '../../sampler.js';
import type { ContainerStats } from '../../docker/stats.js';
import type { VmStats } from '../../vm/stats.js';
import type { AlertRule, NotificationChannel } from '@servix/types';
import { bad, notFound } from '../../http.js';
import { loadConfig, saveConfig } from './state.js';
import { monitoringOverview } from './overview.js';
import { deliver } from './notify.js';
import { METRICS } from './evaluate.js';
import { maskSmtpUrl } from './smtp.js';

/** GET /v1/monitoring — the whole page, from real host state. */
export function monitoringRoutes(history: History, sampler: Sampler, containers: ContainerStats, vms: VmStats): Routes {
  const withConfig = async (change: (c: Awaited<ReturnType<typeof loadConfig>>) => void) => {
    const c = await loadConfig();
    change(c);
    await saveConfig(c);
    return { ok: true };
  };

  return {
    'GET /v1/monitoring': () => monitoringOverview(history, sampler, containers, vms),

    'POST /v1/monitoring/services': ({ body }) =>
      withConfig((c) => {
        if (!Array.isArray(body.units) || body.units.length > 60) throw bad('INVALID_INPUT', 'units: a list of unit names');
        c.services = body.units.map(String).map((u) => u.replace(/\.service$/, '')).filter(Boolean);
      }),

    'POST /v1/monitoring/rules': ({ body }) =>
      withConfig((c) => {
        const rule = body.rule as AlertRule | undefined;
        if (!rule || typeof rule.ruleName !== 'string' || !rule.ruleName.trim()) throw bad('INVALID_INPUT', 'ruleName is required');
        const next: AlertRule = {
          // A new rule arrives without an id (or with an empty one): it gets its own, never another rule's.
          id: rule.id || `rule-${randomUUID().slice(0, 8)}`,
          ruleName: rule.ruleName.trim(),
          metric: (METRICS as readonly string[]).includes(rule.metric) ? rule.metric : 'CPU',
          condition: ['>', '>=', '<', '<=', '='].includes(rule.condition) ? rule.condition : '>',
          threshold: String(rule.threshold ?? '80%'),
          duration: rule.duration ?? '5 min',
          active: rule.active !== false,
        };
        const i = c.rules.findIndex((r) => r.id === next.id);
        if (i >= 0) c.rules[i] = next;
        else c.rules.push(next);
      }),

    'POST /v1/monitoring/rules/delete': ({ body }) =>
      withConfig((c) => {
        const before = c.rules.length;
        c.rules = c.rules.filter((r) => r.id !== body.id);
        if (c.rules.length === before) throw notFound('Rule');
      }),

    'POST /v1/monitoring/channels': ({ body }) =>
      withConfig((c) => {
        const ch = body.channel as NotificationChannel | undefined;
        if (!ch || !['Email', 'Slack', 'Discord', 'Telegram', 'Push (Web)'].includes(ch.channel)) throw bad('INVALID_INPUT', 'channel must be Email, Slack, Discord, Telegram or Push (Web)');
        const next: NotificationChannel = {
          id: ch.id || `ch-${randomUUID().slice(0, 8)}`,
          channel: ch.channel,
          status: ch.status === 'Enabled' ? 'Enabled' : 'Disabled',
          details: String(ch.details ?? 'Not configured'),
        };
        const i = c.channels.findIndex((x) => x.id === next.id || x.channel === next.channel);
        // The page only ever sees the SMTP password masked: sent back unchanged, it means "keep it".
        if (i >= 0 && next.details === maskSmtpUrl(c.channels[i]!.details)) next.details = c.channels[i]!.details;
        if (i >= 0) c.channels[i] = next;
        else c.channels.push(next);
      }),

    'POST /v1/monitoring/channels/delete': ({ body }) =>
      withConfig((c) => {
        const before = c.channels.length;
        c.channels = c.channels.filter((x) => x.id !== body.id);
        if (c.channels.length === before) throw notFound('Channel');
      }),

    // Sends a real test message through the channel, exactly as an alert would be sent.
    'POST /v1/monitoring/channels/test': async ({ body }) => {
      const c = await loadConfig();
      const ch = c.channels.find((x) => x.id === body.id);
      if (!ch) throw notFound('Channel');
      try {
        const r = await deliver(ch, { title: 'Test alert', description: 'This is a test from Servix Monitoring & Alerts.', severity: 'Info', time: new Date().toISOString() });
        return { ok: true, ms: r.ms, status: r.status, message: r.status === 250 ? `Test email accepted by the mail server (${r.ms} ms)` : `Test message delivered to ${ch.channel} (HTTP ${r.status}, ${r.ms} ms)` };
      } catch (e) {
        return { ok: false, ms: 0, message: (e as Error).message };
      }
    },
  };
}
