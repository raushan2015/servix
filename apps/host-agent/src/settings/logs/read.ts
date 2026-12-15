// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogEntry, LogLevel, LogQueryResult, LogSource } from '@servix/types';
import { demux, engine, ref } from '../../docker/engine.js';
import { hostCmd } from '../../host-cmd.js';
import { hostTimeZone } from '../../host-time.js';
import { AgentError } from '../../http.js';
import { levelOfPriority, lineId, parseDmesg, parseLine } from './parse.js';

export interface LogFilter {
  level: LogLevel | null;
  q: string;
  /** Epoch ms. */
  since: number | null;
  until: number | null;
  limit: number;
}

const PRIORITY: Record<LogLevel, string> = { critical: '0..2', error: '3..3', warning: '4..4', info: '5..6', debug: '7..7' };
const FIELDS = '__REALTIME_TIMESTAMP,__CURSOR,_HOSTNAME,SYSLOG_IDENTIFIER,_COMM,_PID,SYSLOG_PID,PRIORITY,MESSAGE,_EXE,_SYSTEMD_UNIT';
const MAX_SCAN = 10_000;

interface JournalRecord {
  __REALTIME_TIMESTAMP?: string;
  __CURSOR?: string;
  _HOSTNAME?: string;
  SYSLOG_IDENTIFIER?: string;
  _COMM?: string;
  _PID?: string;
  SYSLOG_PID?: string;
  PRIORITY?: string;
  MESSAGE?: string | number[] | null;
  _EXE?: string;
  _SYSTEMD_UNIT?: string;
}

const text = (m: JournalRecord['MESSAGE']) => (Array.isArray(m) ? Buffer.from(m).toString('utf8') : (m ?? ''));

function fromJournal(r: JournalRecord, zone: string): LogEntry {
  const at = r.__REALTIME_TIMESTAMP ? new Date(Number(r.__REALTIME_TIMESTAMP) / 1000) : null;
  const service = r.SYSLOG_IDENTIFIER ?? r._COMM ?? 'journal';
  const pid = Number(r._PID ?? r.SYSLOG_PID) || null;
  const message = text(r.MESSAGE);
  const cursor = r.__CURSOR ?? '';
  const id = `${/;i=([0-9a-f]+)/.exec(cursor)?.[1] ?? ''}-${r.__REALTIME_TIMESTAMP ?? ''}`;
  const stamp = at ? at.toLocaleString('en-US', { timeZone: zone, month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).replace(',', '') : '';
  return {
    id,
    at: at ? at.toISOString() : null,
    host: r._HOSTNAME ?? null,
    service,
    pid,
    level: levelOfPriority(Number(r.PRIORITY ?? 6)),
    message,
    raw: `${stamp} ${r._HOSTNAME ?? ''} ${service}${pid ? `[${pid}]` : ''}: ${message}`.trim(),
    origin: r._EXE ?? null,
    unit: r._SYSTEMD_UNIT ?? null,
  };
}

async function journal(source: LogSource, f: LogFilter): Promise<LogEntry[]> {
  const args = ['journalctl', '-o', 'json', '--no-pager', '-q', '-n', String(f.q ? MAX_SCAN : f.limit + 1)];
  if (f.since) args.push(`--since=@${Math.floor(f.since / 1000)}`);
  if (f.until) args.push(`--until=@${Math.ceil(f.until / 1000)}`);
  if (f.level) args.push('-p', PRIORITY[f.level]);
  if (source.id === 'security') args.push('SYSLOG_FACILITY=4', 'SYSLOG_FACILITY=10');
  else if (source.kind === 'unit') args.push('-u', source.id.slice('unit:'.length));
  else if (source.id === 'kernel') args.push('-k');
  else if (source.id === 'kernel:previous') args.push('-k', '-b', '-1');
  // --output-fields keeps the answer small; systemd < 236 lacks it.
  let r = await hostCmd([...args, `--output-fields=${FIELDS}`], 60_000);
  if (r.code !== 0 && /output-fields|unrecognized/i.test(r.err)) r = await hostCmd(args, 60_000);
  if (r.code !== 0 && !r.out) throw new AgentError(422, 'JOURNAL_FAILED', r.err.trim().split('\n')[0] || 'journalctl failed');
  const zone = await hostTimeZone();
  const out: LogEntry[] = [];
  for (const line of r.out.split('\n')) {
    if (!line.startsWith('{')) continue;
    try {
      out.push(fromJournal(JSON.parse(line) as JournalRecord, zone));
    } catch {
      /* a line cut off at the output limit */
    }
  }
  return out;
}

async function file(source: LogSource, f: LogFilter): Promise<LogEntry[]> {
  const path = source.path!;
  const n = String(f.q || f.level ? MAX_SCAN : f.limit + 1);
  const r = f.q ? await hostCmd(['sh', '-c', 'grep -i -F -e "$1" -- "$2" | tail -n "$3"', 'sh', f.q, path, n], 60_000) : await hostCmd(['tail', '-n', n, path], 60_000);
  if (r.code !== 0 && r.code !== 1 && !r.out) throw new AgentError(422, 'LOG_READ_FAILED', r.err.trim().split('\n')[0] || `Cannot read ${path}`);
  const zone = await hostTimeZone();
  const seen = new Map<string, number>();
  const name = path.split('/').pop()!.replace(/\.log$/, '');
  return r.out
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => parseLine(l, lineId(l, seen), name, path, zone));
}

async function docker(source: LogSource, f: LogFilter): Promise<LogEntry[]> {
  const name = source.id.slice('docker:'.length);
  const qs = new URLSearchParams({ stdout: '1', stderr: '1', timestamps: '1', tail: String(f.q || f.level ? MAX_SCAN : f.limit + 1) });
  if (f.since) qs.set('since', String(Math.floor(f.since / 1000)));
  if (f.until) qs.set('until', String(Math.ceil(f.until / 1000)));
  const r = await engine('GET', `/containers/${ref(name)}/logs?${qs}`, undefined, 60_000);
  if (r.status >= 300) throw new AgentError(422, 'DOCKER_ERROR', r.body.toString('utf8').slice(0, 200));
  const seen = new Map<string, number>();
  return demux(r.body)
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => {
      const m = /^(\d{4}-\d{2}-\d{2}T\S+Z)\s?(.*)$/.exec(l);
      const e = parseLine(m ? m[2]! : l, lineId(l, seen), name, `container ${name}`);
      return { ...e, at: m ? new Date(m[1]!).toISOString() : e.at, raw: l };
    });
}

async function dmesg(): Promise<LogEntry[]> {
  let r = await hostCmd(['dmesg', '-x', '--time-format', 'iso'], 30_000);
  if (r.code !== 0) r = await hostCmd(['dmesg'], 30_000);
  const seen = new Map<string, number>();
  return r.out
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => parseDmesg(l, lineId(l, seen)));
}

/** Entries of one source, filtered, oldest first, at most `limit` (the newest ones). */
export async function readLogs(source: LogSource, f: LogFilter, hasJournal: boolean): Promise<LogQueryResult> {
  let entries: LogEntry[];
  if (source.kind === 'file') entries = await file(source, f);
  else if (source.kind === 'docker') entries = await docker(source, f);
  else if (source.kind === 'kernel' && !hasJournal) entries = await dmesg();
  else entries = await journal(source, f);
  const q = f.q.toLowerCase();
  const matched = entries.filter((e) => {
    if (f.level && e.level !== f.level) return false;
    if (q && !e.raw.toLowerCase().includes(q)) return false;
    const t = e.at ? Date.parse(e.at) : null;
    if (f.since && (t == null || t < f.since)) return false;
    if (f.until && (t == null || t > f.until)) return false;
    return true;
  });
  return { source, entries: matched.slice(-f.limit), truncated: matched.length > f.limit };
}
