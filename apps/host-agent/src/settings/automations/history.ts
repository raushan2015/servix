// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  AutomationCompletionEvent,
  AutomationLogChunk,
  AutomationRun,
  AutomationRunStatus,
  AutomationRunsPage,
} from '@servix/types';
import { bad, notFound } from '../../http.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';
import {
  assertSafeAutomationId,
  assertSafeRunId,
  eventsDirPath,
  runDirPath,
  runLogPath,
  runMetaPath,
} from './store.js';

export interface StoredRunMeta extends AutomationRun {
  pgid?: number | null;
  runnerPid?: number | null;
  runnerStart?: string | null;
  procStart?: string | null;
}

function toPublicRun(m: StoredRunMeta): AutomationRun {
  return {
    id: m.id,
    automationId: m.automationId,
    automationName: m.automationName,
    versionId: m.versionId ?? null,
    versionNumber: m.versionNumber ?? null,
    sourceHash: m.sourceHash ?? null,
    trigger: m.trigger ?? 'cron',
    triggeredBy: m.triggeredBy ?? null,
    triggeredByName: m.triggeredByName ?? null,
    status: m.status,
    startedAt: m.startedAt,
    finishedAt: m.finishedAt ?? null,
    durationSec: m.durationSec ?? null,
    exitCode: m.exitCode ?? null,
    signal: m.signal ?? null,
    interpreter: m.interpreter ?? null,
    runAs: m.runAs ?? null,
    pid: m.pid ?? null,
    reason: m.reason ?? null,
    truncated: Boolean(m.truncated),
    logBytes: Number(m.logBytes ?? 0),
  };
}

export async function readRunMeta(
  automationId: string,
  runId: string,
  ops: AutomationHostOps = defaultHostOps,
): Promise<StoredRunMeta | null> {
  const path = runMetaPath(automationId, runId, ops);
  const raw = await ops.read(path);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredRunMeta;
  } catch {
    return null;
  }
}

export async function findRunMetaByRunId(
  runId: string,
  automationId?: string,
  ops: AutomationHostOps = defaultHostOps,
): Promise<StoredRunMeta | null> {
  const safeRunId = assertSafeRunId(runId);
  if (automationId) {
    return readRunMeta(automationId, safeRunId, ops);
  }
  const r = await ops.cmd([
    'sh',
    '-c',
    'for f in "$1"/runs/*/"$2.json"; do [ -f "$f" ] && { cat "$f"; exit 0; }; done; exit 1',
    'sh',
    ops.baseDir,
    safeRunId,
  ]);
  if (r.code !== 0 || !r.out.trim()) return null;
  try {
    return JSON.parse(r.out) as StoredRunMeta;
  } catch {
    return null;
  }
}

/**
 * Reads all run metadata records (optionally scoped to one automation), sorted newest first.
 */
export async function readAllRuns(
  automationId?: string,
  ops: AutomationHostOps = defaultHostOps,
): Promise<StoredRunMeta[]> {
  const glob = automationId ? `${runDirPath(automationId, ops)}/*.json` : `${ops.baseDir}/runs/*/*.json`;
  const r = await ops.cmd([
    'sh',
    '-c',
    'for f in $1; do [ -f "$f" ] || continue; echo "@@RUN@@"; cat "$f"; echo ""; done',
    'sh',
    glob,
  ]);
  if (r.code !== 0 || !r.out) return [];
  const list: StoredRunMeta[] = [];
  for (const chunk of r.out.split('@@RUN@@\n').slice(1)) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as StoredRunMeta;
      if (parsed && typeof parsed.id === 'string' && typeof parsed.automationId === 'string') {
        list.push(parsed);
      }
    } catch {
      // ignore partially written or corrupted record
    }
  }
  return list.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

export async function listRunsPage(
  opts: { automationId?: string; status?: AutomationRunStatus; limit?: number; cursor?: string },
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationRunsPage> {
  const limit = Math.min(200, Math.max(1, opts.limit ?? 25));
  let all = await readAllRuns(opts.automationId, ops);
  if (opts.status) all = all.filter((r) => r.status === opts.status);
  const total = all.length;

  let startIdx = 0;
  if (opts.cursor) {
    const idx = all.findIndex((r) => `${r.startedAt}|${r.id}` === opts.cursor || r.id === opts.cursor);
    if (idx >= 0) startIdx = idx + 1;
  }

  const slice = all.slice(startIdx, startIdx + limit);
  const nextItem = all[startIdx + limit];
  const last = slice[slice.length - 1];
  const nextCursor = nextItem && last ? `${last.startedAt}|${last.id}` : null;
  return {
    runs: slice.map(toPublicRun),
    nextCursor,
    total,
  };
}

/**
 * Reads an incremental byte chunk from a run's log file so live log viewers
 * poll only newly appended bytes instead of re-transferring the full file.
 */
export async function readRunLogChunk(
  runId: string,
  opts: { automationId?: string; offset?: number; limit?: number },
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationLogChunk> {
  const safeRunId = assertSafeRunId(runId);
  const meta = await findRunMetaByRunId(safeRunId, opts.automationId, ops);
  if (!meta) throw notFound('Automation run');

  const safeAutoId = assertSafeAutomationId(meta.automationId);
  const logFile = runLogPath(safeAutoId, safeRunId, ops);
  const offset = Math.max(0, Math.floor(opts.offset ?? 0));
  const limit = Math.min(262_144, Math.max(1024, Math.floor(opts.limit ?? 65_536)));

  const stat = await ops.stat(logFile);
  const totalBytes = stat?.size ?? 0;

  let text = '';
  if (totalBytes > offset) {
    // dd with byte-granularity skip/count works across GNU coreutils and busybox.
    const r = await ops.cmd([
      'sh',
      '-c',
      'dd if="$1" bs=1 skip="$2" count="$3" 2>/dev/null || tail -c "+$(($2 + 1))" "$1" | head -c "$3"',
      'sh',
      logFile,
      String(offset),
      String(limit),
    ]);
    if (r.code === 0) text = r.out;
  }

  const bytesRead = Buffer.byteLength(text, 'utf8');
  const nextOffset = Math.min(totalBytes, offset + bytesRead);
  const active = meta.status === 'running' || meta.status === 'queued';
  return {
    runId: meta.id,
    automationId: meta.automationId,
    offset,
    nextOffset,
    totalBytes,
    eof: !active && nextOffset >= totalBytes,
    truncated: Boolean(meta.truncated),
    status: meta.status,
    text,
  };
}

/**
 * Reads durable completion events after `afterSeq` for API notification delivery.
 */
export async function readCompletionEvents(
  afterSeq = 0,
  limit = 100,
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationCompletionEvent[]> {
  const dir = eventsDirPath(ops);
  const r = await ops.cmd([
    'sh',
    '-c',
    'for f in "$1"/*.json; do [ -f "$f" ] || continue; echo "@@EVT@@"; cat "$f"; echo ""; done',
    'sh',
    dir,
  ]);
  if (r.code !== 0 || !r.out) return [];
  const events: AutomationCompletionEvent[] = [];
  for (const chunk of r.out.split('@@EVT@@\n').slice(1)) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    try {
      const evt = JSON.parse(trimmed) as AutomationCompletionEvent;
      if (evt && typeof evt.seq === 'number' && evt.seq > afterSeq) {
        events.push(evt);
      }
    } catch {
      // ignore malformed event file
    }
  }
  return events.sort((a, b) => a.seq - b.seq).slice(0, Math.min(500, Math.max(1, limit)));
}

export async function pruneCompletionEvents(
  keepLatest = 1000,
  ops: AutomationHostOps = defaultHostOps,
): Promise<void> {
  const dir = eventsDirPath(ops);
  if (keepLatest < 10) throw bad('INVALID_INPUT', 'keepLatest must be >= 10');
  await ops.cmd([
    'sh',
    '-c',
    'ls -1 "$1"/*.json 2>/dev/null | sort | head -n -"$2" | while read -r f; do rm -f "$f"; done',
    'sh',
    dir,
    String(keepLatest),
  ]);
}
