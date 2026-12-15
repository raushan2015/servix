// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogEntry, LogLevel } from '@servix/types';
import { fromWall } from '../../host-time.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** syslog priority (0–7) → page level. */
export function levelOfPriority(p: number): LogLevel {
  if (p <= 2) return 'critical';
  if (p === 3) return 'error';
  if (p === 4) return 'warning';
  if (p === 7) return 'debug';
  return 'info';
}

/** Level from the text itself, for files and containers that carry no priority. */
export function inferLevel(text: string): LogLevel {
  const token = /\b(EMERG|ALERT|CRIT(?:ICAL)?|FATAL|PANIC|ERR(?:OR)?|WARN(?:ING)?|INFO|NOTICE|DEBUG|TRACE)\b/.exec(text)?.[1];
  if (token) {
    if (/^(EMERG|ALERT|CRIT|FATAL|PANIC)/.test(token)) return 'critical';
    if (/^ERR/.test(token)) return 'error';
    if (/^WARN/.test(token)) return 'warning';
    if (/^(DEBUG|TRACE)/.test(token)) return 'debug';
    return 'info';
  }
  if (/\b(panic|out of memory|oom-kill|killed process|segfault|kernel bug|critical|fatal)\b/i.test(text)) return 'critical';
  if (/\b(error|failed|failure|denied|refused|unable to|cannot|can't|timed? ?out)\b/i.test(text)) return 'error';
  if (/\b(warn(ing)?|deprecated|degraded|retry(ing)?)\b/i.test(text)) return 'warning';
  return 'info';
}

/** "Sep 22 10:24:31" in the host's zone (no year): this year, or last year if that would be in the future. */
function bsdDate(zone: string, mon: string, day: string, time: string): Date | null {
  const m = MONTHS.indexOf(mon.toLowerCase());
  if (m < 0) return null;
  const now = new Date();
  const [h = 0, mi = 0, s = 0] = time.split(':').map(Number);
  let d = fromWall(zone, now.getUTCFullYear(), m + 1, Number(day), h, mi, s);
  if (d.getTime() > now.getTime() + 86_400_000) d = fromWall(zone, now.getUTCFullYear() - 1, m + 1, Number(day), h, mi, s);
  return d;
}

/** BusyBox syslogd (Alpine) puts "facility.level" between the host and the program: "… host daemon.warn crond[13716]: …". */
const RFC3164 = /^(\w{3})\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})\s+(\S+)\s+(?:[a-z0-9]+\.(emerg|alert|crit|err|warn|notice|info|debug)\s+)?([^\s:[]+)(?:\[(\d+)\])?:\s?(.*)$/;
const PRIORITIES = ['emerg', 'alert', 'crit', 'err', 'warn', 'notice', 'info', 'debug'];
/** rsyslog's RFC 3339 format ("T" between date and time); "2026-09-22 10:24:31 …" lines (dpkg, apps) are not syslog. */
const ISO = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\s+(\S+)\s+([^\s:[]+)(?:\[(\d+)\])?:\s?(.*)$/;
const LEADING_ISO = /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\]?\s*(.*)$/;
const CLF = /\[(\d{2})\/(\w{3})\/(\d{4}):(\d{2}:\d{2}:\d{2}) ([+-]\d{4})\]/;

/** ISO timestamp; one without an offset is the host's local time. */
function isoDate(s: string, zone = 'UTC'): Date | null {
  const t = s.replace(',', '.').replace(' ', 'T');
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(t)) {
    const d = new Date(t.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$/.exec(t);
  if (!m) return null;
  const d = fromWall(zone, +m[1]!, +m[2]!, +m[3]!, +m[4]!, +m[5]!, +m[6]!);
  return new Date(d.getTime() + Number(`0.${m[7] ?? '0'}`) * 1000);
}

/**
 * One line of a text log: syslog (BSD or ISO timestamps), a line that starts
 * with an ISO timestamp, or a web-server access line. Anything else keeps its
 * text with no time.
 */
export function parseLine(line: string, id: string, fallbackService: string, origin: string | null, zone = 'UTC'): LogEntry {
  let at: Date | null = null;
  let host: string | null = null;
  let service = fallbackService;
  let pid: number | null = null;
  let message = line;
  let priority = -1;
  let m = RFC3164.exec(line);
  if (m) {
    at = bsdDate(zone, m[1]!, m[2]!, m[3]!);
    [host, service, message] = [m[4]!, m[6]!, m[8]!];
    pid = m[7] ? Number(m[7]) : null;
    priority = m[5] ? PRIORITIES.indexOf(m[5]) : -1;
  } else if ((m = ISO.exec(line))) {
    at = isoDate(m[1]!, zone);
    [host, service, message] = [m[2]!, m[3]!, m[5]!];
    pid = m[4] ? Number(m[4]) : null;
  } else if ((m = LEADING_ISO.exec(line))) {
    at = isoDate(m[1]!, zone);
    message = m[2]!;
  } else if ((m = CLF.exec(line))) {
    at = isoDate(`${m[3]}-${String(MONTHS.indexOf(m[2]!.toLowerCase()) + 1).padStart(2, '0')}-${m[1]}T${m[4]}${m[5]!.slice(0, 3)}:${m[5]!.slice(3)}`);
  }
  return { id, at: at ? at.toISOString() : null, host, service, pid, level: priority >= 0 ? levelOfPriority(priority) : inferLevel(message), message, raw: line, origin, unit: null };
}

/** `dmesg -x --time-format iso`: "kern  :info  : 2026-09-22T10:24:31,123456+09:00 message". */
export function parseDmesg(line: string, id: string): LogEntry {
  const m = /^(\w+)\s*:(\w+)\s*:\s*(\S+)\s+(.*)$/.exec(line);
  if (!m) {
    const b = /^\[\s*[\d.]+\]\s*(.*)$/.exec(line);
    const msg = b ? b[1]! : line;
    return { id, at: null, host: null, service: 'kernel', pid: null, level: inferLevel(msg), message: msg, raw: line, origin: 'dmesg', unit: null };
  }
  const prio = ['emerg', 'alert', 'crit', 'err', 'warn', 'notice', 'info', 'debug'].indexOf(m[2]!);
  const at = isoDate(m[3]!);
  return { id, at: at ? at.toISOString() : null, host: null, service: m[1] === 'kern' ? 'kernel' : m[1]!, pid: null, level: prio >= 0 ? levelOfPriority(prio) : inferLevel(m[4]!), message: m[4]!, raw: line, origin: 'dmesg', unit: null };
}

/** Stable id for a line (FNV-1a of the text + how many identical lines came before). */
export function lineId(raw: string, seen: Map<string, number>): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) h = Math.imul(h ^ raw.charCodeAt(i), 0x01000193);
  const key = (h >>> 0).toString(36);
  const n = seen.get(key) ?? 0;
  seen.set(key, n + 1);
  return n ? `${key}-${n}` : key;
}
