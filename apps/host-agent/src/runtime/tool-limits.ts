// Author: RAUSHAN KUMAR CHAUDHARY
import type { CliToolDefinition } from '@servix/ai';
import type { RuntimeToolLimit } from '@servix/types';
import type { Target } from './target.js';

const MIN_VALID_YEAR_MS = Date.UTC(2000, 0, 1);

const WINDOW_ORDER: Record<RuntimeToolLimit['window'], number> = { '5h': 0, weekly: 1, other: 2 };

function clampPct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Normalizes Unix seconds, Unix milliseconds, or ISO timestamps; drops epoch-0 / invalid dates. */
export function toIso(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
    const ms = v > 1e12 ? v : v * 1000;
    return ms >= MIN_VALID_YEAR_MS ? new Date(ms).toISOString() : null;
  }
  if (typeof v === 'string' && v.trim()) {
    const ms = Date.parse(v);
    return Number.isFinite(ms) && ms >= MIN_VALID_YEAR_MS ? new Date(ms).toISOString() : null;
  }
  return null;
}

function extractJson(output: string): Record<string, unknown> | null {
  const start = output.indexOf('{');
  if (start < 0) return null;
  try {
    const parsed = JSON.parse(output.slice(start));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Parses `agy usage --json` output into normalized 5-hour / weekly available limits. */
export function parseAntigravityLimits(output: string): RuntimeToolLimit[] {
  const root = extractJson(output);
  const cmd = root?.command as Record<string, unknown> | undefined;
  const data = cmd?.data as Record<string, unknown> | undefined;
  const groups = Array.isArray(data?.groups) ? data.groups : [];
  const out: RuntimeToolLimit[] = [];
  for (const rawGroup of groups) {
    if (!rawGroup || typeof rawGroup !== 'object') continue;
    const g = rawGroup as Record<string, unknown>;
    const groupName = typeof g.name === 'string' && g.name.trim() ? g.name.trim() : null;
    const buckets = Array.isArray(g.buckets) ? g.buckets : [];
    const groupLimits: RuntimeToolLimit[] = [];
    for (const rawBucket of buckets) {
      if (!rawBucket || typeof rawBucket !== 'object') continue;
      const b = rawBucket as Record<string, unknown>;
      if (typeof b.remaining_fraction !== 'number' || !Number.isFinite(b.remaining_fraction)) continue;
      const rawWin = typeof b.window === 'string' ? b.window.toLowerCase() : '';
      const window: RuntimeToolLimit['window'] = rawWin === '5h' ? '5h' : rawWin === 'weekly' ? 'weekly' : 'other';
      const label = window === '5h' ? '5-hour' : window === 'weekly' ? 'Weekly' : typeof b.name === 'string' && b.name.trim() ? b.name.trim() : 'Limit';
      groupLimits.push({
        group: groupName,
        window,
        label,
        availablePct: clampPct(b.remaining_fraction * 100),
        resetsAt: toIso(b.reset_time),
      });
    }
    groupLimits.sort((a, b) => WINDOW_ORDER[a.window] - WINDOW_ORDER[b.window]);
    out.push(...groupLimits);
  }
  return out;
}

function classifyCodexWindow(mins: unknown): { window: RuntimeToolLimit['window']; label: string } {
  const m = typeof mins === 'number' && Number.isFinite(mins) && mins > 0 ? mins : 0;
  if (m > 0 && m <= 360) return { window: '5h', label: '5-hour' };
  if (m >= 9000 && m <= 11520) return { window: 'weekly', label: 'Weekly' };
  if (m >= 1440) return { window: 'other', label: `${Math.round(m / 1440)}-day` };
  if (m >= 60) return { window: 'other', label: `${Math.round(m / 60)}-hour` };
  return { window: 'other', label: 'Limit' };
}

function codexEntryLimits(entry: Record<string, unknown>, group: string | null): RuntimeToolLimit[] {
  const list: RuntimeToolLimit[] = [];
  for (const key of ['primary', 'secondary'] as const) {
    const raw = entry[key];
    if (!raw || typeof raw !== 'object') continue;
    const w = raw as Record<string, unknown>;
    if (typeof w.usedPercent !== 'number' || !Number.isFinite(w.usedPercent)) continue;
    const { window, label } = classifyCodexWindow(w.windowDurationMins);
    list.push({
      group,
      window,
      label,
      availablePct: clampPct(100 - w.usedPercent),
      resetsAt: toIso(w.resetsAt),
    });
  }
  list.sort((a, b) => WINDOW_ORDER[a.window] - WINDOW_ORDER[b.window]);
  return list;
}

/** Parses `codex app-server` `account/rateLimits/read` JSON-RPC response. */
export function parseCodexLimits(output: string): RuntimeToolLimit[] {
  const root = extractJson(output);
  const result = (root?.result && typeof root.result === 'object' ? root.result : root) as Record<string, unknown> | null;
  if (!result) return [];

  const byId = result.rateLimitsByLimitId && typeof result.rateLimitsByLimitId === 'object' ? (result.rateLimitsByLimitId as Record<string, unknown>) : null;
  const entries = byId ? Object.values(byId).filter((v): v is Record<string, unknown> => !!v && typeof v === 'object') : [];

  if (entries.length > 1) {
    const out: RuntimeToolLimit[] = [];
    for (const entry of entries) {
      const name = typeof entry.limitName === 'string' && entry.limitName.trim() ? entry.limitName.trim() : typeof entry.limitId === 'string' && entry.limitId.trim() ? entry.limitId.trim() : null;
      out.push(...codexEntryLimits(entry, name));
    }
    if (out.length > 0) return out;
  }

  const single = (result.rateLimits && typeof result.rateLimits === 'object' ? result.rateLimits : entries[0]) as Record<string, unknown> | undefined;
  return single ? codexEntryLimits(single, null) : [];
}

function claudeBucket(raw: unknown, window: RuntimeToolLimit['window'], label: string, group: string | null): RuntimeToolLimit | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  const used = typeof b.used_percentage === 'number' ? b.used_percentage : typeof b.utilization === 'number' ? b.utilization : null;
  if (used === null || !Number.isFinite(used)) return null;
  return {
    group,
    window,
    label,
    availablePct: clampPct(100 - used),
    resetsAt: toIso(b.resets_at ?? b.reset ?? b.resetsAt),
  };
}

/** Parses Claude Code's `control_response` for `get_usage` into normalized limits. */
export function parseClaudeLimits(output: string): RuntimeToolLimit[] {
  const root = extractJson(output);
  if (!root) return [];
  const outer = root.response && typeof root.response === 'object' ? (root.response as Record<string, unknown>) : root;
  const inner = outer.response && typeof outer.response === 'object' ? (outer.response as Record<string, unknown>) : outer;
  const rl = inner.rate_limits && typeof inner.rate_limits === 'object' ? (inner.rate_limits as Record<string, unknown>) : null;
  if (!rl) return [];

  const out: RuntimeToolLimit[] = [];
  const fiveH = claudeBucket(rl.five_hour, '5h', '5-hour', null);
  const sevenD = claudeBucket(rl.seven_day, 'weekly', 'Weekly', null);
  if (fiveH) out.push(fiveH);
  if (sevenD) out.push(sevenD);

  const sonnet = claudeBucket(rl.seven_day_sonnet, 'weekly', 'Weekly', 'Sonnet');
  const opus = claudeBucket(rl.seven_day_opus, 'weekly', 'Weekly', 'Opus');
  if (sonnet) out.push(sonnet);
  if (opus) out.push(opus);
  return out;
}

const CODEX_PROBE = `
const { spawn } = require('node:child_process');
const p = spawn('codex', ['app-server', '--stdio'], { stdio: ['pipe', 'pipe', 'ignore'] });
let buf = '';
const done = (out) => { if (out) process.stdout.write(out); try { p.kill(); } catch {} process.exit(0); };
const timer = setTimeout(() => done(''), 9000);
p.stdout.on('data', (d) => {
  buf += d.toString('utf8');
  const lines = buf.split('\\n');
  buf = lines.pop() || '';
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const m = JSON.parse(line);
      if (m.id === 1) {
        p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'initialized' }) + '\\n');
        p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'account/rateLimits/read', params: {} }) + '\\n');
      } else if (m.id === 2) {
        clearTimeout(timer);
        done(line);
      }
    } catch {}
  }
});
p.on('error', () => { clearTimeout(timer); done(''); });
p.on('close', () => { clearTimeout(timer); process.exit(0); });
p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'servix', version: '1.0' }, capabilities: {} } }) + '\\n');
`.trim();

const CLAUDE_PROBE = `
const { spawn } = require('node:child_process');
const p = spawn('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--setting-sources', ''], { stdio: ['pipe', 'pipe', 'ignore'] });
let buf = '';
const done = (out) => { if (out) process.stdout.write(out); try { p.kill(); } catch {} process.exit(0); };
const timer = setTimeout(() => done(''), 9000);
p.stdout.on('data', (d) => {
  buf += d.toString('utf8');
  const lines = buf.split('\\n');
  buf = lines.pop() || '';
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const m = JSON.parse(line);
      const rid = m.request_id || (m.response && m.response.request_id);
      if (rid === 'init_1') {
        p.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'usage_1', request: { subtype: 'get_usage', skip_behaviors: true } }) + '\\n');
      } else if (rid === 'usage_1') {
        clearTimeout(timer);
        done(line);
      }
    } catch {}
  }
});
p.on('error', () => { clearTimeout(timer); done(''); });
p.on('close', () => { clearTimeout(timer); process.exit(0); });
p.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'init_1', request: { subtype: 'initialize' } }) + '\\n');
`.trim();

/**
 * Queries live usage limit windows from the vendor's own CLI (never reading credential files).
 * Always returns `[]` on error or when the tool does not expose quota data.
 */
export async function toolLimits(target: Target, tool: CliToolDefinition, env: Record<string, string>): Promise<RuntimeToolLimit[]> {
  try {
    if (tool.key === 'antigravity-cli') {
      const r = await target.exec('agy usage --json 2>/dev/null', { env, timeoutMs: 15_000 });
      return r.code === 0 ? parseAntigravityLimits(r.output) : [];
    }
    if (tool.key === 'codex') {
      const r = await target.exec('node', { env, timeoutMs: 12_000, input: Buffer.from(CODEX_PROBE, 'utf8') });
      return r.code === 0 ? parseCodexLimits(r.output) : [];
    }
    if (tool.key === 'claude-code') {
      const r = await target.exec('node', { env, timeoutMs: 12_000, input: Buffer.from(CLAUDE_PROBE, 'utf8') });
      return r.code === 0 ? parseClaudeLimits(r.output) : [];
    }
  } catch {
    return [];
  }
  return [];
}
