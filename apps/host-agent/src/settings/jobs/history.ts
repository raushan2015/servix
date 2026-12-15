// Author: RAUSHAN KUMAR CHAUDHARY
import type { JobRun } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead } from '../../host-fs.js';
import { bad } from '../../http.js';
import { JOBS_DIR } from './store.js';

/** history.log: "S <job> <run> <trigger>" when a run starts, "E <job> <run> <end> <code>" when it ends. */
export async function readRuns(): Promise<JobRun[]> {
  const text = (await hostRead(`${JOBS_DIR}/history.log`)) ?? '';
  const runs = new Map<string, JobRun>();
  for (const line of text.split('\n')) {
    const [kind, jobId, run, a, b] = line.trim().split(/\s+/);
    if (!jobId || !run || !/^\d+-\d+$/.test(run)) continue;
    const key = `${jobId}/${run}`;
    const start = Number(run.split('-')[0]) * 1000;
    if (kind === 'S') runs.set(key, { id: run, jobId, startedAt: new Date(start).toISOString(), finishedAt: null, exitCode: null, status: 'running', durationSec: null, trigger: a === 'manual' ? 'manual' : 'cron' });
    else if (kind === 'E') {
      const end = Number(a) * 1000;
      const code = Number(b);
      const r = runs.get(key) ?? { id: run, jobId, startedAt: new Date(start).toISOString(), finishedAt: null, exitCode: null, status: 'running' as const, durationSec: null, trigger: 'cron' as const };
      runs.set(key, { ...r, finishedAt: new Date(end).toISOString(), exitCode: code, status: code === 0 ? 'success' : 'failed', durationSec: Math.max(0, Math.round((end - start) / 1000)) });
    }
  }
  // A start without an end more than a day old: the server went down mid-run.
  const stale = Date.now() - 86_400_000;
  return [...runs.values()]
    .map((r) => (r.status === 'running' && Date.parse(r.startedAt) < stale ? { ...r, status: 'failed' as const } : r))
    .sort((x, y) => Date.parse(y.startedAt) - Date.parse(x.startedAt));
}

export async function runOutput(jobId: string, run: string): Promise<{ text: string; truncated: boolean }> {
  if (!/^[a-z0-9]{6,32}$/.test(jobId) || !/^\d+-\d+$/.test(run)) throw bad('INVALID_INPUT', 'Invalid run');
  const r = await hostCmd(['tail', '-c', '262144', `${JOBS_DIR}/runs/${jobId}/${run}.log`]);
  if (r.code !== 0) throw bad('NOT_FOUND', 'The output of this run is no longer kept');
  return { text: r.out, truncated: r.out.length >= 262144 };
}
