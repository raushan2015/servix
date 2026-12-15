// Author: RAUSHAN KUMAR CHAUDHARY
import type { JobCategory, ScheduledJob } from '@servix/types';
import { jobSchema, type JobInput } from '@servix/validation';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostTimeZone } from '../../host-time.js';
import { bad, notFound } from '../../http.js';
import { syncCrontab } from './crontab.js';
import { jobsOverview, nextRun } from './overview.js';
import { newJobId, readJobs, RUNNER, writeJobs, type StoredJob } from './store.js';

/** Validate with the same schema as the API (the agent never trusts its caller's shape). */
function checked(body: unknown) {
  const r = jobSchema.safeParse(body);
  if (!r.success) throw bad('INVALID_INPUT', r.error.issues[0]?.message ?? 'Invalid job');
  return r.data;
}

async function persist(jobs: StoredJob[]) {
  await writeJobs(jobs);
  await syncCrontab(jobs);
}

async function asJob(j: StoredJob): Promise<ScheduledJob> {
  return { ...j, managed: true, source: 'Servix', user: 'root', lastRun: null, nextRun: j.enabled ? nextRun(j.schedule, await hostTimeZone()) : null };
}

export async function saveJob(body: Record<string, unknown>): Promise<ScheduledJob> {
  const input = checked(body);
  const jobs = await readJobs();
  const now = new Date().toISOString();
  let job: StoredJob;
  if (input.id) {
    const i = jobs.findIndex((j) => j.id === input.id);
    if (i < 0) throw notFound('Job');
    job = { ...jobs[i]!, ...input, id: input.id, updatedAt: now };
    jobs[i] = job;
  } else {
    job = { ...input, id: newJobId(), createdAt: now, updatedAt: now };
    jobs.push(job);
  }
  await persist(jobs);
  return asJob(job);
}

export async function setJobEnabled(id: unknown, enabled: unknown): Promise<ScheduledJob> {
  const jobs = await readJobs();
  const job = jobs.find((j) => j.id === id);
  if (!job) throw notFound('Job');
  job.enabled = enabled === true;
  job.updatedAt = new Date().toISOString();
  await persist(jobs);
  return asJob(job);
}

export async function deleteJob(id: unknown): Promise<{ ok: true }> {
  const jobs = await readJobs();
  if (!jobs.some((j) => j.id === id)) throw notFound('Job');
  await persist(jobs.filter((j) => j.id !== id));
  await hostCmd(['rm', '-rf', `/var/lib/servix/cron/runs/${String(id)}`]);
  return { ok: true };
}

/**
 * Run Now: Servix jobs go through the runner (recorded like a cron run);
 * a root job from the system crontabs is started as-is, in the background.
 */
export async function runJob(id: unknown): Promise<{ ok: true }> {
  if (typeof id !== 'string') throw notFound('Job');
  if ((await readJobs()).some((j) => j.id === id)) {
    // Detached from this request (setsid where available); the runner records the result.
    await hostCmdOk(['sh', '-c', 'if command -v setsid >/dev/null 2>&1; then setsid "$0" "$1" manual; else "$0" "$1" manual; fi >/dev/null 2>&1 </dev/null &', RUNNER, id]);
    return { ok: true };
  }
  const foreign = (await jobsOverview()).jobs.find((j) => !j.managed && j.id === id);
  if (!foreign) throw notFound('Job');
  if (foreign.user !== 'root') throw bad('UNSUPPORTED', `This job runs as ${foreign.user}; start it from a terminal as that user`);
  await hostCmdOk(['sh', '-c', '(sh -c "$0") >/dev/null 2>&1 </dev/null &', foreign.command]);
  return { ok: true };
}

const CATEGORIES: JobCategory[] = ['backup', 'maintenance', 'updates', 'monitoring', 'docker', 'database', 'sync', 'reports', 'custom'];

/** Import: this page's JSON export, or crontab lines ("m h dom mon dow command"). */
export async function importJobs(text: unknown): Promise<{ imported: number }> {
  if (typeof text !== 'string' || !text.trim()) throw bad('INVALID_INPUT', 'Nothing to import');
  let inputs: JobInput[] = [];
  const t = text.trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    let v: unknown;
    try {
      v = JSON.parse(t);
    } catch {
      throw bad('INVALID_INPUT', 'The file is not valid JSON');
    }
    const list = Array.isArray(v) ? v : (v as { jobs?: unknown[] }).jobs;
    if (!Array.isArray(list)) throw bad('INVALID_INPUT', 'Expected a list of jobs');
    inputs = list.map((j) => {
      const o = j as Record<string, unknown>;
      return { name: String(o.name ?? ''), description: String(o.description ?? ''), command: String(o.command ?? ''), schedule: String(o.schedule ?? ''), category: CATEGORIES.includes(o.category as JobCategory) ? (o.category as JobInput['category']) : 'custom', enabled: o.enabled !== false };
    });
  } else {
    for (const raw of t.split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(line)) continue;
      const m = /^(@\w+|(?:\S+\s+){4}\S+)\s+(.+)$/.exec(line);
      if (!m) throw bad('INVALID_INPUT', `Not a crontab line: ${line.slice(0, 80)}`);
      const cmd = m[2]!;
      inputs.push({ name: (cmd.split(/\s+/)[0] ?? 'job').split('/').pop()!.slice(0, 80), description: 'Imported from crontab', command: cmd, schedule: m[1]!, category: 'custom', enabled: true });
    }
  }
  if (!inputs.length) throw bad('INVALID_INPUT', 'No jobs found');
  if (inputs.length > 200) throw bad('INVALID_INPUT', 'At most 200 jobs at a time');
  const valid = inputs.map((i, n) => {
    const r = jobSchema.safeParse(i);
    if (!r.success) throw bad('INVALID_INPUT', `Job ${n + 1}: ${r.error.issues[0]?.message ?? 'invalid'}`);
    return r.data;
  });
  const jobs = await readJobs();
  const now = new Date().toISOString();
  for (const v of valid) jobs.push({ ...v, id: newJobId(), createdAt: now, updatedAt: now });
  await persist(jobs);
  return { imported: valid.length };
}

