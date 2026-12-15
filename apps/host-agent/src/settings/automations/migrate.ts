// Author: RAUSHAN KUMAR CHAUDHARY
import type { AutomationCategory, AutomationMigrationResult, AutomationPolicy, AutomationTrigger } from '@servix/types';
import type { StoredJob } from '../jobs/store.js';
import { readRootCrontab, syncAutomationCrontab } from './crontab.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';
import { ensureRunnerInstalled } from './runner-script.js';
import {
  ensureAutomationLayout,
  readManifest,
  runMetaPath,
  stageImmutableVersion,
  writeManifest,
  type StoredAutomation,
} from './store.js';

const VALID_CATEGORIES = new Set<AutomationCategory>([
  'backup',
  'maintenance',
  'updates',
  'monitoring',
  'docker',
  'database',
  'sync',
  'reports',
  'custom',
]);

interface MigrationMarker {
  migratedAt: string;
  migratedIds: string[];
  backupPath: string | null;
}

function markerPath(ops: AutomationHostOps): string {
  return `${ops.baseDir}/state/legacy-migration.json`;
}

function defaultLegacyPolicy(): AutomationPolicy {
  return {
    runAs: 'root',
    workingDirectory: '/tmp',
    args: [],
    variables: [],
    secretBindings: [],
    timeoutSec: 3600,
    overlapPolicy: 'skip',
    maxParallel: 1,
    retryCount: 0,
    retryDelaySec: 30,
    logRetentionCount: 50,
    logRetentionDays: 30,
    maxLogBytes: 1024 * 1024,
  };
}

function parseLegacyHistory(
  historyText: string,
  jobNameById: Map<string, string>,
): Array<{
  id: string;
  automationId: string;
  automationName: string;
  startedAt: string;
  finishedAt: string | null;
  durationSec: number | null;
  exitCode: number | null;
  status: 'running' | 'success' | 'failed';
  trigger: 'cron' | 'manual';
}> {
  const runs = new Map<
    string,
    {
      id: string;
      automationId: string;
      automationName: string;
      startedAt: string;
      finishedAt: string | null;
      durationSec: number | null;
      exitCode: number | null;
      status: 'running' | 'success' | 'failed';
      trigger: 'cron' | 'manual';
    }
  >();

  for (const raw of historyText.split('\n')) {
    const [kind, jobId, run, a, b] = raw.trim().split(/\s+/);
    if (!jobId || !run || !/^\d+-\d+$/.test(run) || !jobNameById.has(jobId)) continue;
    const key = `${jobId}/${run}`;
    const startMs = Number(run.split('-')[0]) * 1000;
    const name = jobNameById.get(jobId) ?? jobId;
    if (kind === 'S') {
      runs.set(key, {
        id: run,
        automationId: jobId,
        automationName: name,
        startedAt: new Date(startMs).toISOString(),
        finishedAt: null,
        durationSec: null,
        exitCode: null,
        status: 'running',
        trigger: a === 'manual' ? 'manual' : 'cron',
      });
    } else if (kind === 'E') {
      const endMs = Number(a) * 1000;
      const code = Number(b);
      const prev = runs.get(key) ?? {
        id: run,
        automationId: jobId,
        automationName: name,
        startedAt: new Date(startMs).toISOString(),
        finishedAt: null,
        durationSec: null,
        exitCode: null,
        status: 'running' as const,
        trigger: 'cron' as const,
      };
      runs.set(key, {
        ...prev,
        finishedAt: new Date(endMs).toISOString(),
        durationSec: Math.max(0, Math.round((endMs - startMs) / 1000)),
        exitCode: Number.isFinite(code) ? code : 1,
        status: code === 0 ? 'success' : 'failed',
      });
    }
  }
  return [...runs.values()];
}

/**
 * Idempotent, backup-first migration from legacy `/var/lib/servix/cron`
 * Scheduled Jobs into `/var/lib/servix/automations`.
 *
 * Guarantees:
 * - Preserves legacy IDs, `/bin/sh` interpreter, and `root` execution identity until explicitly changed.
 * - Takes a verified snapshot of legacy files + crontab before cutover.
 * - Atomically replaces the legacy crontab block with the Automations block (zero duplicate triggers).
 * - Rolls back crontab on any cutover failure while leaving `/var/lib/servix/cron` intact.
 */
export async function migrateLegacyScheduledJobs(
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationMigrationResult> {
  await ensureAutomationLayout(ops);

  const existingMarker = await ops.read(markerPath(ops));
  if (existingMarker) {
    const manifest = await readManifest(ops);
    const activeCronCount = manifest.automations.filter(
      (a) => a.state !== 'archived' && a.enabled && a.trigger.enabled && (a.trigger.type === 'cron' || a.trigger.type === 'boot'),
    ).length;
    return { migrated: 0, skipped: 0, backupPath: null, activeCronCount };
  }

  const rawLegacy = await ops.read(`${ops.legacyDir}/jobs.json`);
  if (!rawLegacy) {
    await ops.write(
      markerPath(ops),
      `${JSON.stringify({ migratedAt: new Date().toISOString(), migratedIds: [], backupPath: null } satisfies MigrationMarker, null, 2)}\n`,
      '600',
    );
    return { migrated: 0, skipped: 0, backupPath: null, activeCronCount: 0 };
  }

  let legacyJobs: StoredJob[] = [];
  try {
    const parsed = JSON.parse(rawLegacy) as { jobs?: StoredJob[] };
    legacyJobs = Array.isArray(parsed.jobs) ? parsed.jobs.filter((j) => /^[a-z0-9]{6,32}$/.test(j.id)) : [];
  } catch {
    legacyJobs = [];
  }

  if (!legacyJobs.length) {
    await ops.write(
      markerPath(ops),
      `${JSON.stringify({ migratedAt: new Date().toISOString(), migratedIds: [], backupPath: null } satisfies MigrationMarker, null, 2)}\n`,
      '600',
    );
    return { migrated: 0, skipped: 0, backupPath: null, activeCronCount: 0 };
  }

  // 1. Snapshot legacy directory + current root crontab before making any cutover changes.
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = `${ops.baseDir}/state/legacy-backup-${stamp}`;
  const originalCrontab = await readRootCrontab(ops);
  await ops.cmdOk([
    'sh',
    '-c',
    'set -e; mkdir -p "$1"; chmod 700 "$1"; cp -a "$2" "$1/cron"',
    'sh',
    backupDir,
    ops.legacyDir,
  ]);
  await ops.write(`${backupDir}/root.crontab`, originalCrontab, '600');

  const manifest = await readManifest(ops);
  const existingIds = new Set(manifest.automations.map((a) => a.id));
  const stagedAutomations: StoredAutomation[] = [...manifest.automations];
  const migratedIds: string[] = [];
  let skipped = 0;

  try {
    await ensureRunnerInstalled(ops);

    for (const job of legacyJobs) {
      if (existingIds.has(job.id)) {
        skipped++;
        continue;
      }
      const category: AutomationCategory = VALID_CATEGORIES.has(job.category as AutomationCategory)
        ? (job.category as AutomationCategory)
        : 'custom';
      const isBoot = job.schedule.trim() === '@reboot';
      const trigger: AutomationTrigger = {
        type: isBoot ? 'boot' : 'cron',
        expression: isBoot ? null : job.schedule.trim(),
        runAt: null,
        timezone: null,
        enabled: job.enabled,
        catchUpPolicy: 'skip',
        maxCatchUp: 1,
      };
      const source = `#!/bin/sh\n# Migrated from Scheduled Jobs: ${job.name.replace(/\n/g, ' ')}\n${job.command}\n`;
      const policy = defaultLegacyPolicy();
      const version = await stageImmutableVersion(
        {
          automationId: job.id,
          version: 1,
          language: 'sh',
          interpreter: '/bin/sh',
          source,
          runAs: 'root',
          authoredBy: null,
          authoredByName: 'Migration',
          note: 'Migrated from legacy Scheduled Jobs',
        },
        ops,
      );

      stagedAutomations.push({
        id: job.id,
        name: job.name,
        description: job.description ?? '',
        category,
        tags: ['migrated'],
        language: 'sh',
        interpreter: '/bin/sh',
        state: job.enabled ? 'active' : 'paused',
        enabled: job.enabled,
        legacyJob: true,
        trigger,
        policy,
        currentVersionId: version.id,
        publishedVersion: 1,
        versions: [version],
        createdAt: job.createdAt || new Date().toISOString(),
        updatedAt: job.updatedAt || new Date().toISOString(),
      });
      migratedIds.push(job.id);
    }

    // 2. Migrate historical run metadata and logs without overwriting newer records.
    const historyText = (await ops.read(`${ops.legacyDir}/history.log`)) ?? '';
    const nameById = new Map(legacyJobs.map((j) => [j.id, j.name]));
    const parsedRuns = parseLegacyHistory(historyText, nameById);
    for (const r of parsedRuns) {
      const targetMeta = runMetaPath(r.automationId, r.id, ops);
      if ((await ops.read(targetMeta)) !== null) continue;
      const metaObj = {
        id: r.id,
        automationId: r.automationId,
        automationName: r.automationName,
        versionId: null,
        versionNumber: 1,
        sourceHash: null,
        trigger: r.trigger,
        triggeredBy: null,
        triggeredByName: r.trigger === 'cron' ? 'Scheduler' : 'Legacy',
        status: r.status === 'running' ? 'interrupted' : r.status,
        startedAt: r.startedAt,
        finishedAt: r.finishedAt,
        durationSec: r.durationSec,
        exitCode: r.exitCode,
        signal: null,
        interpreter: '/bin/sh',
        runAs: 'root',
        pid: null,
        reason: r.status === 'running' ? 'Interrupted prior to migration' : null,
        truncated: false,
        logBytes: 0,
      };
      await ops.write(targetMeta, `${JSON.stringify(metaObj, null, 2)}\n`, '600');
      await ops.cmd([
        'sh',
        '-c',
        'if [ -f "$1" ] && [ ! -f "$2" ]; then cp -p "$1" "$2"; fi',
        'sh',
        `${ops.legacyDir}/runs/${r.automationId}/${r.id}.log`,
        `${ops.baseDir}/runs/${r.automationId}/${r.id}.log`,
      ]);
    }

    // 3. Write manifest atomically, then switch crontab ownership in one call.
    await writeManifest({ ...manifest, automations: stagedAutomations }, ops);
    const { activeCount } = await syncAutomationCrontab(stagedAutomations, { removeLegacyBlock: true }, ops);

    // 4. Assert expected active cron count matches enabled scheduled automations.
    const expectedActive = stagedAutomations.filter(
      (a) => a.state !== 'archived' && a.enabled && a.trigger.enabled && (a.trigger.type === 'cron' || a.trigger.type === 'boot'),
    ).length;
    if (activeCount !== expectedActive) {
      throw new Error(`Crontab active count mismatch after migration (expected ${expectedActive}, got ${activeCount})`);
    }

    await ops.write(
      markerPath(ops),
      `${JSON.stringify({ migratedAt: new Date().toISOString(), migratedIds, backupPath: backupDir } satisfies MigrationMarker, null, 2)}\n`,
      '600',
    );
    return { migrated: migratedIds.length, skipped, backupPath: backupDir, activeCronCount: activeCount };
  } catch (err) {
    // Roll back crontab to pre-migration snapshot if cutover failed.
    if (originalCrontab.trim()) {
      await ops.cmd(['crontab', '-'], 15_000, `${originalCrontab.trimEnd()}\n`).catch(() => undefined);
    }
    throw err;
  }
}
