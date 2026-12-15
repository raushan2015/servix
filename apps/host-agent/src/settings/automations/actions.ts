// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  AutomationCapabilities,
  AutomationCompletionEvent,
  AutomationLogChunk,
  AutomationPreflightResult,
  AutomationRun,
  AutomationRunStarted,
  AutomationRunsPage,
  AutomationsOverview,
  AutomationStopResult,
  AutomationSummary,
  AutomationVersion,
  SystemCronJob,
} from '@servix/types';
import {
  automationDraftInputSchema,
  automationIdSchema,
  automationRunIdSchema,
  automationRunStatus,
  preflightAutomationSchema,
  runAutomationSchema,
} from '@servix/validation';
import { bad, notFound } from '../../http.js';
import { detectCapabilities, resolveInterpreter } from './capabilities.js';
import { listSystemCronJobs, syncAutomationCrontab } from './crontab.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';
import { listRunsPage, readAllRuns, readCompletionEvents, readRunLogChunk } from './history.js';
import { migrateLegacyScheduledJobs } from './migrate.js';
import { computeNextRuns, preflightAutomation } from './preflight.js';
import { ensureRunnerInstalled } from './runner-script.js';
import {
  assertSafeAutomationId,
  assertSafeOsUser,
  deleteAutomationFiles,
  ensureAutomationLayout,
  newAutomationId,
  readManifest,
  readVersionSource,
  stageImmutableVersion,
  writeManifest,
  type StoredAutomation,
} from './store.js';
import { startAutomationRun, stopAutomationRun } from './supervisor.js';

function summarizeAutomation(
  a: StoredAutomation,
  runsForAuto: AutomationRun[],
  hostTz: string,
): AutomationSummary {
  const lastRun = runsForAuto[0] ?? null;
  const runningCount = runsForAuto.filter((r) => r.status === 'running' || r.status === 'queued').length;
  const nextRuns = a.enabled && a.trigger.enabled ? computeNextRuns(a.trigger, hostTz, 1) : [];
  return {
    id: a.id,
    name: a.name,
    description: a.description,
    category: a.category,
    tags: a.tags,
    language: a.language,
    state: a.state,
    enabled: a.enabled,
    privileged: a.policy.runAs === 'root',
    hasDraftChanges: false,
    publishedVersion: a.publishedVersion,
    currentVersionId: a.currentVersionId,
    trigger: a.trigger,
    runAs: a.policy.runAs,
    lastRun,
    nextRun: nextRuns[0] ?? null,
    runningCount,
    legacyJob: a.legacyJob,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

export async function getAutomationsOverview(ops: AutomationHostOps = defaultHostOps): Promise<AutomationsOverview> {
  await migrateLegacyScheduledJobs(ops).catch(() => undefined);
  const [manifest, allRuns, caps] = await Promise.all([readManifest(ops), readAllRuns(undefined, ops), detectCapabilities(ops)]);

  const runsByAuto = new Map<string, AutomationRun[]>();
  for (const r of allRuns) {
    const arr = runsByAuto.get(r.automationId) ?? [];
    arr.push(r);
    runsByAuto.set(r.automationId, arr);
  }

  const automations = manifest.automations
    .filter((a) => a.state !== 'archived')
    .map((a) => summarizeAutomation(a, runsByAuto.get(a.id) ?? [], caps.timeZone));

  const cutoff24h = Date.now() - 86_400_000;
  const recent24h = allRuns.filter((r) => Date.parse(r.startedAt) >= cutoff24h);

  return {
    automations,
    totalCount: automations.length,
    activeCount: automations.filter((a) => a.enabled).length,
    runs24h: recent24h.length,
    success24h: recent24h.filter((r) => r.status === 'success').length,
    failed24h: recent24h.filter((r) => r.status === 'failed' || r.status === 'timed_out' || r.status === 'interrupted').length,
    runningCount: allRuns.filter((r) => r.status === 'running' || r.status === 'queued').length,
    cronRunning: caps.cronRunning,
    cronDaemon: caps.cronDaemon,
    timeZone: caps.timeZone,
  };
}

export async function getAutomationHostDetail(
  automationId: string,
  includeSource: boolean,
  ops: AutomationHostOps = defaultHostOps,
): Promise<{
  summary: AutomationSummary;
  publishedSource: string | null;
  publishedPolicy: StoredAutomation['policy'];
  versions: AutomationVersion[];
}> {
  const id = assertSafeAutomationId(automationId);
  const [manifest, runs, caps] = await Promise.all([readManifest(ops), readAllRuns(id, ops), detectCapabilities(ops)]);
  const a = manifest.automations.find((x) => x.id === id);
  if (!a) throw notFound('Automation');

  const currentVersion = a.versions.find((v) => v.id === a.currentVersionId) ?? a.versions[a.versions.length - 1];
  const publishedSource = includeSource && currentVersion ? await readVersionSource(id, currentVersion, ops) : null;

  const versions: AutomationVersion[] = await Promise.all(
    [...a.versions]
      .sort((x, y) => y.version - x.version)
      .map(async (v) => ({
        id: v.id,
        version: v.version,
        automationId: v.automationId,
        language: v.language,
        interpreter: v.interpreter,
        sourceHash: v.sourceHash,
        source: includeSource ? ((await readVersionSource(id, v, ops)) ?? undefined) : undefined,
        authoredBy: v.authoredBy,
        authoredByName: v.authoredByName,
        publishedAt: v.publishedAt,
        note: v.note,
      })),
  );

  return {
    summary: summarizeAutomation(a, runs, caps.timeZone),
    publishedSource,
    publishedPolicy: a.policy,
    versions,
  };
}

export async function publishAutomation(
  body: Record<string, unknown>,
  ops: AutomationHostOps = defaultHostOps,
): Promise<{ summary: AutomationSummary; version: AutomationVersion }> {
  const parsed = automationDraftInputSchema.safeParse(body);
  if (!parsed.success) {
    throw bad('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Invalid automation payload');
  }
  const input = parsed.data;
  const rawId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : newAutomationId();
  const id = assertSafeAutomationId(rawId);
  const runAs = assertSafeOsUser(input.policy.runAs);
  const actorId = typeof body.authoredBy === 'string' ? body.authoredBy : null;
  const actorName = typeof body.authoredByName === 'string' ? body.authoredByName : null;

  const [caps, interp] = await Promise.all([detectCapabilities(ops), resolveInterpreter(input.language, ops)]);
  if (!interp.available || !interp.path) {
    throw bad('INTERPRETER_MISSING', `${interp.label} is not installed on this server`);
  }
  if (!caps.allowedUsers.includes(runAs)) {
    throw bad('INVALID_RUN_AS', `User "${runAs}" is not allowlisted on this server`);
  }

  // Run syntax preflight before staging immutable version
  const preflight = await preflightAutomation(
    { language: input.language, source: input.source, trigger: input.trigger, policy: input.policy },
    ops,
  );
  const failed = preflight.checks.find((c) => c.status === 'fail');
  if (failed) {
    throw bad('PREFLIGHT_FAILED', `${failed.label}: ${failed.detail}`);
  }

  await ensureAutomationLayout(ops);
  await ensureRunnerInstalled(ops);

  const manifest = await readManifest(ops);
  const existingIdx = manifest.automations.findIndex((a) => a.id === id);
  const existing = existingIdx >= 0 ? manifest.automations[existingIdx]! : null;
  const nextVersionNumber = (existing?.publishedVersion ?? 0) + 1;
  const now = new Date().toISOString();

  const staged = await stageImmutableVersion(
    {
      automationId: id,
      version: nextVersionNumber,
      language: input.language,
      interpreter: interp.path,
      source: input.source,
      runAs,
      authoredBy: actorId,
      authoredByName: actorName,
      note: input.note ?? '',
    },
    ops,
  );

  const enableSchedule = typeof body.enableSchedule === 'boolean' ? body.enableSchedule : input.trigger.enabled;
  const trigger = { ...input.trigger, enabled: enableSchedule };
  const enabled = trigger.type === 'manual' ? enableSchedule : trigger.enabled;

  const updated: StoredAutomation = {
    id,
    name: input.name,
    description: input.description,
    category: input.category,
    tags: input.tags,
    language: input.language,
    interpreter: interp.path,
    state: enabled ? 'active' : 'paused',
    enabled,
    legacyJob: existing?.legacyJob ?? false,
    trigger,
    policy: { ...input.policy, runAs },
    currentVersionId: staged.id,
    publishedVersion: nextVersionNumber,
    versions: [...(existing?.versions ?? []), staged].slice(-50),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const nextList = [...manifest.automations];
  if (existingIdx >= 0) nextList[existingIdx] = updated;
  else nextList.push(updated);

  await writeManifest({ ...manifest, automations: nextList }, ops);
  await syncAutomationCrontab(nextList, { removeLegacyBlock: true }, ops);

  const runs = await readAllRuns(id, ops);
  return {
    summary: summarizeAutomation(updated, runs, caps.timeZone),
    version: {
      id: staged.id,
      version: staged.version,
      automationId: staged.automationId,
      language: staged.language,
      interpreter: staged.interpreter,
      sourceHash: staged.sourceHash,
      authoredBy: staged.authoredBy,
      authoredByName: staged.authoredByName,
      publishedAt: staged.publishedAt,
      note: staged.note,
    },
  };
}

export async function setAutomationEnabled(
  automationId: string,
  enabled: boolean,
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationSummary> {
  const id = assertSafeAutomationId(automationId);
  const manifest = await readManifest(ops);
  const idx = manifest.automations.findIndex((a) => a.id === id);
  if (idx < 0) throw notFound('Automation');

  const current = manifest.automations[idx]!;
  const updated: StoredAutomation = {
    ...current,
    enabled,
    state: enabled ? 'active' : 'paused',
    trigger: { ...current.trigger, enabled },
    updatedAt: new Date().toISOString(),
  };
  const nextList = [...manifest.automations];
  nextList[idx] = updated;

  await writeManifest({ ...manifest, automations: nextList }, ops);
  await syncAutomationCrontab(nextList, { removeLegacyBlock: true }, ops);

  const [runs, caps] = await Promise.all([readAllRuns(id, ops), detectCapabilities(ops)]);
  return summarizeAutomation(updated, runs, caps.timeZone);
}

export async function deletePublishedAutomation(
  automationId: string,
  ops: AutomationHostOps = defaultHostOps,
): Promise<{ ok: true }> {
  const id = assertSafeAutomationId(automationId);
  const manifest = await readManifest(ops);
  const existing = manifest.automations.find((a) => a.id === id);
  if (!existing) return { ok: true };

  // Refuse deleting while an active execution is still running unless stopped first
  const activeRuns = (await readAllRuns(id, ops)).filter((r) => r.status === 'running' || r.status === 'queued');
  if (activeRuns.length > 0) {
    throw bad('AUTOMATION_RUNNING', 'Stop active runs before deleting this automation');
  }

  const nextList = manifest.automations.filter((a) => a.id !== id);
  await writeManifest({ ...manifest, automations: nextList }, ops);
  await syncAutomationCrontab(nextList, { removeLegacyBlock: true }, ops);
  await deleteAutomationFiles(id, ops);
  return { ok: true };
}

export async function runAutomationAction(
  body: Record<string, unknown>,
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationRunStarted> {
  const idCheck = automationIdSchema.safeParse(body.id);
  if (!idCheck.success) throw bad('INVALID_INPUT', 'Invalid automation identifier');
  const optsCheck = runAutomationSchema.safeParse(body);
  if (!optsCheck.success) throw bad('INVALID_INPUT', optsCheck.error.issues[0]?.message ?? 'Invalid run options');
  return startAutomationRun(
    {
      automationId: idCheck.data,
      trigger: 'manual',
      versionId: optsCheck.data.versionId,
      idempotencyKey: optsCheck.data.idempotencyKey,
      actorId: typeof body.actorId === 'string' ? body.actorId : null,
      actorName: typeof body.actorName === 'string' ? body.actorName : null,
    },
    ops,
  );
}

export async function stopRunAction(
  body: Record<string, unknown>,
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationStopResult> {
  const runIdCheck = automationRunIdSchema.safeParse(body.runId);
  if (!runIdCheck.success) throw bad('INVALID_INPUT', 'Invalid run identifier');
  const automationId = typeof body.automationId === 'string' && body.automationId ? assertSafeAutomationId(body.automationId) : undefined;
  return stopAutomationRun(runIdCheck.data, { automationId }, ops);
}

export async function preflightAutomationAction(
  body: Record<string, unknown>,
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationPreflightResult> {
  const parsed = preflightAutomationSchema.safeParse(body);
  if (!parsed.success || !parsed.data.language || !parsed.data.source || !parsed.data.trigger || !parsed.data.policy) {
    throw bad('INVALID_INPUT', 'Preflight requires language, source, trigger, and policy');
  }
  return preflightAutomation(
    {
      language: parsed.data.language,
      source: parsed.data.source,
      trigger: parsed.data.trigger,
      policy: parsed.data.policy,
    },
    ops,
  );
}

export async function listAutomationRunsAction(
  query: { automationId?: string; status?: string; limit?: number; cursor?: string },
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationRunsPage> {
  const automationId = query.automationId ? assertSafeAutomationId(query.automationId) : undefined;
  const parsedStatus = query.status ? automationRunStatus.safeParse(query.status) : null;
  if (parsedStatus && !parsedStatus.success) throw bad('INVALID_INPUT', 'Invalid run status filter');
  return listRunsPage(
    {
      automationId,
      status: parsedStatus?.data,
      limit: query.limit,
      cursor: query.cursor,
    },
    ops,
  );
}

export async function readAutomationLogAction(
  query: { runId: string; automationId?: string; offset?: number; limit?: number },
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationLogChunk> {
  return readRunLogChunk(
    query.runId,
    { automationId: query.automationId, offset: query.offset, limit: query.limit },
    ops,
  );
}

export async function getAutomationCapabilitiesAction(ops: AutomationHostOps = defaultHostOps): Promise<AutomationCapabilities> {
  return detectCapabilities(ops);
}

export async function getSystemJobsAction(ops: AutomationHostOps = defaultHostOps): Promise<SystemCronJob[]> {
  return listSystemCronJobs(ops);
}

export async function getCompletionEventsAction(
  afterSeq: number,
  limit: number,
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationCompletionEvent[]> {
  return readCompletionEvents(afterSeq, limit, ops);
}
