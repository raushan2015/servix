// Author: RAUSHAN KUMAR CHAUDHARY
import type { JobCategory, JobRun, JobsOverview, ScheduledJob } from '@servix/types';
import { jobSchema } from '@servix/validation';
import { fromWall, wallParts } from '../../host-time.js';
import { bad, notFound } from '../../http.js';
import {
  deletePublishedAutomation,
  getAutomationCapabilitiesAction,
  getAutomationsOverview,
  getSystemJobsAction,
  publishAutomation,
  readAutomationLogAction,
  runAutomationAction,
  setAutomationEnabled,
} from './actions.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';
import { readAllRuns, type StoredRunMeta } from './history.js';
import { migrateLegacyScheduledJobs } from './migrate.js';
import { readManifest, readVersionSource, type StoredAutomation } from './store.js';

function toLegacyRun(r: StoredRunMeta): JobRun {
  const status: JobRun['status'] =
    r.status === 'running' || r.status === 'queued'
      ? 'running'
      : r.status === 'success'
        ? 'success'
        : 'failed';
  return {
    id: r.id,
    jobId: r.automationId,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    exitCode: r.exitCode,
    status,
    durationSec: r.durationSec,
    trigger: r.trigger === 'manual' ? 'manual' : 'cron',
  };
}

function scheduleOf(a: StoredAutomation): string {
  if (a.trigger.type === 'boot') return '@reboot';
  if (a.trigger.type === 'cron' && a.trigger.expression) return a.trigger.expression;
  return '0 0 1 1 *';
}

async function sourceOf(a: StoredAutomation, ops: AutomationHostOps): Promise<string> {
  const ver = a.versions.find((v) => v.id === a.currentVersionId) ?? a.versions[a.versions.length - 1];
  if (!ver) return '';
  return (await readVersionSource(a.id, ver, ops)) ?? '';
}

/**
 * Compatibility adapter backing legacy `/v1/jobs/*` endpoints with the unified
 * Automation store so Scheduled Jobs and Automation never diverge or create
 * duplicate cron entries.
 */
export async function compatJobsOverview(ops: AutomationHostOps = defaultHostOps): Promise<JobsOverview> {
  await migrateLegacyScheduledJobs(ops).catch(() => undefined);
  const [overview, manifest, allRuns, systemJobs] = await Promise.all([
    getAutomationsOverview(ops),
    readManifest(ops),
    readAllRuns(undefined, ops),
    getSystemJobsAction(ops),
  ]);

  const byId = new Map(manifest.automations.map((a) => [a.id, a]));
  const lastRunByAuto = new Map<string, JobRun>();
  for (const r of allRuns) {
    if (!lastRunByAuto.has(r.automationId)) lastRunByAuto.set(r.automationId, toLegacyRun(r));
  }

  const managedJobs: ScheduledJob[] = await Promise.all(
    overview.automations.map(async (s) => {
      const stored = byId.get(s.id);
      const command = stored ? await sourceOf(stored, ops) : '';
      return {
        id: s.id,
        name: s.name,
        description: s.description,
        command,
        schedule: stored ? scheduleOf(stored) : '',
        category: s.category as JobCategory,
        enabled: s.enabled,
        managed: true,
        source: 'Servix',
        user: s.runAs,
        lastRun: lastRunByAuto.get(s.id) ?? null,
        nextRun: s.nextRun,
        createdAt: s.createdAt,
      };
    }),
  );

  const foreignJobs: ScheduledJob[] = systemJobs.map((j) => ({
    id: j.id,
    name: j.name,
    description: `Runs as ${j.user}`,
    command: j.command,
    schedule: j.schedule,
    category: 'system',
    enabled: j.enabled,
    managed: false,
    source: j.source,
    user: j.user,
    lastRun: null,
    nextRun: j.nextRun,
    createdAt: null,
  }));

  const now = Date.now();
  const today = wallParts(overview.timeZone, new Date(now));
  const dayStart = (back: number) => fromWall(overview.timeZone, today.year, today.month, today.day - back).getTime();
  const daily7d = [6, 5, 4, 3, 2, 1, 0].map(
    (back) =>
      allRuns.filter(
        (r) => Date.parse(r.startedAt) >= dayStart(back) && (back === 0 || Date.parse(r.startedAt) < dayStart(back - 1)),
      ).length,
  );

  return {
    jobs: [...managedJobs, ...foreignJobs],
    success24h: overview.success24h,
    failed24h: overview.failed24h,
    executions7d: daily7d.reduce((a, b) => a + b, 0),
    daily7d,
    cronRunning: overview.cronRunning,
    cronDaemon: overview.cronDaemon,
    timeZone: overview.timeZone,
  };
}

export async function compatJobRuns(jobId: string, limit: number, ops: AutomationHostOps = defaultHostOps): Promise<JobRun[]> {
  await migrateLegacyScheduledJobs(ops).catch(() => undefined);
  const runs = await readAllRuns(jobId, ops);
  return runs.slice(0, Math.min(500, Math.max(1, limit))).map(toLegacyRun);
}

export async function compatRunOutput(
  jobId: string,
  runId: string,
  ops: AutomationHostOps = defaultHostOps,
): Promise<{ text: string; truncated: boolean }> {
  const chunk = await readAutomationLogAction({ runId, automationId: jobId, offset: 0, limit: 262_144 }, ops);
  return { text: chunk.text, truncated: chunk.truncated || !chunk.eof };
}

export async function compatSaveJob(
  body: Record<string, unknown>,
  ops: AutomationHostOps = defaultHostOps,
): Promise<ScheduledJob> {
  await migrateLegacyScheduledJobs(ops).catch(() => undefined);
  const parsed = jobSchema.safeParse(body);
  if (!parsed.success) throw bad('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Invalid job');
  const input = parsed.data;
  const isBoot = input.schedule.trim() === '@reboot';
  const { summary } = await publishAutomation(
    {
      id: input.id,
      name: input.name,
      description: input.description,
      category: input.category,
      tags: ['scheduled-job'],
      language: 'sh',
      source: input.command,
      trigger: {
        type: isBoot ? 'boot' : 'cron',
        expression: isBoot ? null : input.schedule,
        runAt: null,
        timezone: null,
        enabled: input.enabled,
        catchUpPolicy: 'skip',
        maxCatchUp: 1,
      },
      policy: {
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
      },
      enableSchedule: input.enabled,
      note: 'Saved via Scheduled Jobs compatibility endpoint',
    },
    ops,
  );
  return {
    id: summary.id,
    name: summary.name,
    description: summary.description,
    command: input.command,
    schedule: input.schedule,
    category: summary.category,
    enabled: summary.enabled,
    managed: true,
    source: 'Servix',
    user: summary.runAs,
    lastRun: null,
    nextRun: summary.nextRun,
    createdAt: summary.createdAt,
  };
}

export async function compatSetJobEnabled(
  id: string,
  enabled: boolean,
  ops: AutomationHostOps = defaultHostOps,
): Promise<ScheduledJob> {
  await migrateLegacyScheduledJobs(ops).catch(() => undefined);
  const summary = await setAutomationEnabled(id, enabled, ops);
  const manifest = await readManifest(ops);
  const stored = manifest.automations.find((a) => a.id === id);
  return {
    id: summary.id,
    name: summary.name,
    description: summary.description,
    command: stored ? await sourceOf(stored, ops) : '',
    schedule: stored ? scheduleOf(stored) : '',
    category: summary.category,
    enabled: summary.enabled,
    managed: true,
    source: 'Servix',
    user: summary.runAs,
    lastRun: null,
    nextRun: summary.nextRun,
    createdAt: summary.createdAt,
  };
}

export async function compatDeleteJob(id: string, ops: AutomationHostOps = defaultHostOps): Promise<{ ok: true }> {
  await migrateLegacyScheduledJobs(ops).catch(() => undefined);
  return deletePublishedAutomation(id, ops);
}

export async function compatRunJob(id: string, ops: AutomationHostOps = defaultHostOps): Promise<{ ok: true }> {
  await migrateLegacyScheduledJobs(ops).catch(() => undefined);
  const manifest = await readManifest(ops);
  if (manifest.automations.some((a) => a.id === id)) {
    await runAutomationAction({ id }, ops);
    return { ok: true };
  }
  const sys = (await getSystemJobsAction(ops)).find((j) => j.id === id);
  if (!sys) throw notFound('Job');
  if (sys.user !== 'root') throw bad('UNSUPPORTED', `This job runs as ${sys.user}; start it from a terminal as that user`);
  await ops.cmdOk(['sh', '-c', '(sh -c "$0") >/dev/null 2>&1 </dev/null &', sys.command]);
  return { ok: true };
}

export async function compatImportJobs(text: unknown, ops: AutomationHostOps = defaultHostOps): Promise<{ imported: number }> {
  await migrateLegacyScheduledJobs(ops).catch(() => undefined);
  if (typeof text !== 'string' || !text.trim()) throw bad('INVALID_INPUT', 'Nothing to import');
  const caps = await getAutomationCapabilitiesAction(ops);
  const t = text.trim();
  const entries: Array<{ name: string; description: string; command: string; schedule: string; category: JobCategory }> = [];

  if (t.startsWith('{') || t.startsWith('[')) {
    let v: unknown;
    try {
      v = JSON.parse(t);
    } catch {
      throw bad('INVALID_INPUT', 'The file is not valid JSON');
    }
    const list = Array.isArray(v) ? v : (v as { jobs?: unknown[] }).jobs;
    if (!Array.isArray(list)) throw bad('INVALID_INPUT', 'Expected a list of jobs');
    for (const raw of list) {
      const o = raw as Record<string, unknown>;
      entries.push({
        name: String(o.name ?? ''),
        description: String(o.description ?? ''),
        command: String(o.command ?? ''),
        schedule: String(o.schedule ?? ''),
        category: (o.category as JobCategory) || 'custom',
      });
    }
  } else {
    for (const raw of t.split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(line)) continue;
      const m = /^(@\w+|(?:\S+\s+){4}\S+)\s+(.+)$/.exec(line);
      if (!m) throw bad('INVALID_INPUT', `Not a crontab line: ${line.slice(0, 80)}`);
      const cmd = m[2]!;
      entries.push({
        name: (cmd.split(/\s+/)[0] ?? 'job').split('/').pop()!.slice(0, 80),
        description: 'Imported from crontab',
        command: cmd,
        schedule: m[1]!,
        category: 'custom',
      });
    }
  }

  if (!entries.length) throw bad('INVALID_INPUT', 'No jobs found');
  if (entries.length > 200) throw bad('INVALID_INPUT', 'At most 200 jobs at a time');

  let imported = 0;
  for (const e of entries) {
    const parsed = jobSchema.safeParse({ ...e, enabled: false });
    if (!parsed.success) throw bad('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Invalid imported job');
    const isBoot = parsed.data.schedule.trim() === '@reboot';
    await publishAutomation(
      {
        name: parsed.data.name,
        description: parsed.data.description,
        category: parsed.data.category,
        tags: ['imported'],
        language: 'sh',
        source: parsed.data.command,
        trigger: {
          type: isBoot ? 'boot' : 'cron',
          expression: isBoot ? null : parsed.data.schedule,
          runAt: null,
          timezone: null,
          enabled: false, // Imported jobs always start disabled until reviewed.
          catchUpPolicy: 'skip',
          maxCatchUp: 1,
        },
        policy: {
          runAs: caps.defaultRunAs,
          workingDirectory: '/tmp',
          args: [],
          variables: [],
          secretBindings: [],
          timeoutSec: 600,
          overlapPolicy: 'skip',
          maxParallel: 1,
          retryCount: 0,
          retryDelaySec: 30,
          logRetentionCount: 50,
          logRetentionDays: 30,
          maxLogBytes: 1024 * 1024,
        },
        enableSchedule: false,
        note: 'Imported via Scheduled Jobs compatibility endpoint (disabled by default)',
      },
      ops,
    );
    imported++;
  }
  return { imported };
}
