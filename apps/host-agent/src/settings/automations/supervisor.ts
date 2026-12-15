// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import type { AutomationRunStarted, AutomationRunTrigger, AutomationStopResult } from '@servix/types';
import { bad, notFound } from '../../http.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';
import { findRunMetaByRunId, readAllRuns, type StoredRunMeta } from './history.js';
import { ensureRunnerInstalled } from './runner-script.js';
import {
  assertSafeAutomationId,
  assertSafeRunId,
  assertSafeVersionId,
  ensureAutomationLayout,
  eventsDirPath,
  readManifest,
  runMetaPath,
} from './store.js';

interface IdempotencyEntry {
  result: AutomationRunStarted;
  expiresAt: number;
}

const idempotencyCache = new Map<string, IdempotencyEntry>();
const IDEMPOTENCY_TTL_MS = 60_000;

function pruneIdempotency(): void {
  const now = Date.now();
  for (const [k, v] of idempotencyCache) {
    if (v.expiresAt <= now) idempotencyCache.delete(k);
  }
}

export function newRunId(): string {
  return `${Math.floor(Date.now() / 1000)}-${randomBytes(4).toString('hex')}`;
}

/**
 * Starts a durable, detached automation run via the standalone host runner.
 * Works identically on systemd and non-systemd Linux distributions.
 */
export async function startAutomationRun(
  input: {
    automationId: string;
    trigger?: AutomationRunTrigger;
    versionId?: string;
    actorId?: string | null;
    actorName?: string | null;
    idempotencyKey?: string;
  },
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationRunStarted> {
  const automationId = assertSafeAutomationId(input.automationId);
  if (input.idempotencyKey) {
    pruneIdempotency();
    const cached = idempotencyCache.get(`${automationId}:${input.idempotencyKey}`);
    if (cached) return cached.result;
  }

  const manifest = await readManifest(ops);
  const automation = manifest.automations.find((a) => a.id === automationId);
  if (!automation) throw notFound('Automation');

  const versionId = input.versionId ? assertSafeVersionId(input.versionId) : automation.currentVersionId;
  if (!automation.versions.some((v) => v.id === versionId)) {
    throw bad('NOT_FOUND', `Version ${versionId} does not exist for this automation`);
  }

  await ensureAutomationLayout(ops);
  const { launcherPath } = await ensureRunnerInstalled(ops);

  const runId = newRunId();
  const trigger = input.trigger ?? 'manual';
  const startedAt = new Date().toISOString();

  const runnerArgs = [launcherPath, automationId, trigger, '--run-id', runId, '--version-id', versionId];
  if (input.actorId) runnerArgs.push('--actor-id', input.actorId);
  if (input.actorName) runnerArgs.push('--actor-name', input.actorName);

  const useSystemd = await ops.hasSystemd();
  if (useSystemd) {
    const unit = `servix-auto-${runId}`;
    const sd = await ops.cmd(['systemd-run', '--quiet', '--collect', '--unit', unit, ...runnerArgs], 15_000);
    if (sd.code !== 0) {
      // Fall back to POSIX setsid detachment if systemd-run is unavailable/restricted.
      await ops.cmdOk([
        'sh',
        '-c',
        'if command -v setsid >/dev/null 2>&1; then setsid "$@" >/dev/null 2>&1 </dev/null & else "$@" >/dev/null 2>&1 </dev/null & fi',
        'sh',
        ...runnerArgs,
      ]);
    }
  } else {
    await ops.cmdOk([
      'sh',
      '-c',
      'if command -v setsid >/dev/null 2>&1; then setsid "$@" >/dev/null 2>&1 </dev/null & else "$@" >/dev/null 2>&1 </dev/null & fi',
      'sh',
      ...runnerArgs,
    ]);
  }

  const result: AutomationRunStarted = {
    runId,
    automationId,
    status: 'running',
    startedAt,
  };
  if (input.idempotencyKey) {
    idempotencyCache.set(`${automationId}:${input.idempotencyKey}`, {
      result,
      expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
    });
  }
  return result;
}

async function isProcAliveOnHost(pid: number, expectedStart: string | null | undefined, ops: AutomationHostOps): Promise<boolean> {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  const r = await ops.cmd([
    'sh',
    '-c',
    'f="/proc/$1/stat"; [ -r "$f" ] || exit 1; cat "$f"',
    'sh',
    String(pid),
  ]);
  if (r.code !== 0 || !r.out) return false;
  if (!expectedStart) return true;
  const close = r.out.lastIndexOf(')');
  if (close < 0) return false;
  const fields = r.out.slice(close + 2).trim().split(/\s+/);
  return fields[19] === expectedStart;
}

async function writeInterruptedEvent(meta: StoredRunMeta, ops: AutomationHostOps): Promise<void> {
  const seqFile = `${ops.baseDir}/state/event-seq`;
  const cur = Number((await ops.read(seqFile))?.trim() ?? '0') || 0;
  const seq = cur + 1;
  await ops.write(seqFile, `${seq}\n`, '600');
  const padded = String(seq).padStart(12, '0');
  const event = {
    seq,
    runId: meta.id,
    automationId: meta.automationId,
    automationName: meta.automationName ?? meta.automationId,
    versionId: meta.versionId ?? null,
    trigger: meta.trigger ?? 'cron',
    status: meta.status,
    exitCode: meta.exitCode ?? null,
    startedAt: meta.startedAt,
    finishedAt: meta.finishedAt ?? new Date().toISOString(),
    durationSec: meta.durationSec ?? 0,
    reason: meta.reason ?? null,
  };
  await ops.write(`${eventsDirPath(ops)}/${padded}-${meta.id}.json`, `${JSON.stringify(event)}\n`, '600');
}

/**
 * Stops an exact running automation execution by `runId`.
 * Validates PID + `/proc/<pid>/stat` start time before signaling to avoid PID reuse hazards.
 */
export async function stopAutomationRun(
  runId: string,
  opts: { automationId?: string; graceMs?: number } = {},
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationStopResult> {
  const safeRunId = assertSafeRunId(runId);
  const meta = await findRunMetaByRunId(safeRunId, opts.automationId, ops);
  if (!meta) throw notFound('Automation run');

  if (meta.status !== 'running' && meta.status !== 'queued') {
    return { runId: meta.id, automationId: meta.automationId, status: meta.status, stopped: false };
  }

  const graceMs = Math.min(30_000, Math.max(500, opts.graceMs ?? 4_000));

  // First signal the runner so it performs a clean process-group shutdown and updates state.
  if (meta.runnerPid && (await isProcAliveOnHost(meta.runnerPid, meta.runnerStart, ops))) {
    await ops.cmd(['kill', '-TERM', String(meta.runnerPid)]);
  }
  // Also signal the child process group directly if verified alive.
  const targetPgid = meta.pgid ?? meta.pid;
  if (targetPgid && (await isProcAliveOnHost(targetPgid, meta.procStart, ops))) {
    await ops.cmd(['sh', '-c', 'kill -TERM -- "-$1" 2>/dev/null || kill -TERM "$1" 2>/dev/null || true', 'sh', String(targetPgid)]);
  }

  // Wait up to graceMs for clean exit
  const deadline = Date.now() + graceMs;
  while (Date.now() < deadline) {
    const fresh = await findRunMetaByRunId(safeRunId, meta.automationId, ops);
    if (fresh && fresh.status !== 'running' && fresh.status !== 'queued') {
      return { runId: fresh.id, automationId: fresh.automationId, status: fresh.status, stopped: true };
    }
    const runnerStill = meta.runnerPid ? await isProcAliveOnHost(meta.runnerPid, meta.runnerStart, ops) : false;
    const childStill = targetPgid ? await isProcAliveOnHost(targetPgid, meta.procStart, ops) : false;
    if (!runnerStill && !childStill) break;
    await new Promise((r) => setTimeout(r, 200));
  }

  // Escalate to SIGKILL if anything verified still lives
  if (targetPgid && (await isProcAliveOnHost(targetPgid, meta.procStart, ops))) {
    await ops.cmd(['sh', '-c', 'kill -KILL -- "-$1" 2>/dev/null || kill -KILL "$1" 2>/dev/null || true', 'sh', String(targetPgid)]);
  }
  if (meta.runnerPid && (await isProcAliveOnHost(meta.runnerPid, meta.runnerStart, ops))) {
    await ops.cmd(['kill', '-KILL', String(meta.runnerPid)]);
  }

  // Remove lock and ensure terminal `cancelled` state is persisted
  await ops.cmd(['rm', '-f', `${ops.baseDir}/locks/${meta.automationId}.d/${meta.id}.json`]);
  const latest = (await findRunMetaByRunId(safeRunId, meta.automationId, ops)) ?? meta;
  if (latest.status === 'running' || latest.status === 'queued') {
    const finishedAt = new Date().toISOString();
    const updated: StoredRunMeta = {
      ...latest,
      status: 'cancelled',
      finishedAt,
      durationSec: Math.max(0, Math.round((Date.parse(finishedAt) - Date.parse(latest.startedAt)) / 1000)),
      signal: 'SIGKILL',
      reason: 'Stopped by user',
    };
    await ops.write(runMetaPath(updated.automationId, updated.id, ops), `${JSON.stringify(updated, null, 2)}\n`, '600');
    await writeInterruptedEvent(updated, ops);
    return { runId: updated.id, automationId: updated.automationId, status: 'cancelled', stopped: true };
  }

  return { runId: latest.id, automationId: latest.automationId, status: latest.status, stopped: true };
}

/**
 * Reconciles orphaned `running` / `queued` runs after a crash or host reboot.
 * Called on host-agent startup so stale runs are never stuck indefinitely.
 */
export async function restoreAutomations(ops: AutomationHostOps = defaultHostOps): Promise<{ reconciled: number }> {
  const runs = await readAllRuns(undefined, ops);
  let reconciled = 0;

  for (const run of runs) {
    if (run.status !== 'running' && run.status !== 'queued') continue;
    const runnerAlive = run.runnerPid ? await isProcAliveOnHost(run.runnerPid, run.runnerStart, ops) : false;
    const childAlive = run.pid ? await isProcAliveOnHost(run.pid, run.procStart, ops) : false;
    if (runnerAlive || childAlive) continue;

    const finishedAt = new Date().toISOString();
    const updated: StoredRunMeta = {
      ...run,
      status: 'interrupted',
      finishedAt,
      durationSec: Math.max(0, Math.round((Date.parse(finishedAt) - Date.parse(run.startedAt)) / 1000)),
      reason: 'Interrupted by host reboot or process termination',
    };
    await ops.write(runMetaPath(updated.automationId, updated.id, ops), `${JSON.stringify(updated, null, 2)}\n`, '600');
    await ops.cmd(['rm', '-f', `${ops.baseDir}/locks/${updated.automationId}.d/${updated.id}.json`]);
    await writeInterruptedEvent(updated, ops);
    reconciled++;
  }

  return { reconciled };
}
