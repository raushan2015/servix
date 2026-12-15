// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import type { JobCategory, JobRun, JobsOverview, ScheduledJob } from '@servix/types';
import { nextCronWall, parseCron } from '@servix/validation';
import { fromWall, hostTimeZone, wallParts } from '../../host-time.js';
import { foreignCronLines, type ForeignCronLine } from './crontab.js';
import { readRuns } from './history.js';
import { readJobs } from './store.js';
import { processRunning } from '../service-ctl.js';

/** Next time a schedule fires, as an instant, in the host's zone. */
export function nextRun(schedule: string, zone: string, now = new Date()): string | null {
  try {
    const w = wallParts(zone, now);
    const n = nextCronWall(parseCron(schedule), w);
    return n ? fromWall(zone, n.year, n.month, n.day, n.hour, n.minute).toISOString() : null;
  } catch {
    return null;
  }
}

/** Which cron daemon runs on the host, if any. */
async function cronDaemon(): Promise<string | null> {
  for (const name of ['cron', 'crond', 'cronie', 'dcron', 'fcron']) if (await processRunning(name)) return name;
  return null;
}

/** A name for a job Servix didn't create: the script it runs ("run-parts /etc/cron.daily" → "cron.daily"). */
function foreignName(command: string): string {
  const paths = command.split(/\s+/).map((t) => t.replace(/[;)]+$/, '')).filter((t) => t.startsWith('/') && !/^\/(run|dev|proc|sys|tmp)\//.test(t));
  const target = paths[paths.length - 1] ?? command.split(/\s+/)[0] ?? command;
  const base = target.split('/').filter(Boolean).pop() ?? target;
  return base.length > 40 ? `${base.slice(0, 40)}…` : base;
}

function foreignCategory(command: string): JobCategory {
  if (/backup|rsync|borg|restic/i.test(command)) return 'backup';
  if (/docker/i.test(command)) return 'docker';
  if (/apt|dnf|yum|update|upgrade/i.test(command)) return 'updates';
  if (/logrotate|clean|tmp|prune/i.test(command)) return 'maintenance';
  if (/mysql|pg_dump|postgres|mongo/i.test(command)) return 'database';
  return 'system';
}

function foreignJob(l: ForeignCronLine, zone: string): ScheduledJob {
  const id = `x${createHash('sha1').update(`${l.source}|${l.schedule}|${l.user}|${l.command}`).digest('hex').slice(0, 11)}`;
  return { id, name: foreignName(l.command), description: `Runs as ${l.user}`, command: l.command, schedule: l.schedule, category: foreignCategory(l.command), enabled: true, managed: false, source: l.source, user: l.user, lastRun: null, nextRun: nextRun(l.schedule, zone), createdAt: null };
}

export async function jobsOverview(): Promise<JobsOverview> {
  const [stored, runs, foreign, zone, daemon] = await Promise.all([readJobs(), readRuns(), foreignCronLines(), hostTimeZone(), cronDaemon()]);
  const lastByJob = new Map<string, JobRun>();
  for (const r of runs) if (!lastByJob.has(r.jobId)) lastByJob.set(r.jobId, r);
  const jobs: ScheduledJob[] = [
    ...stored.map((j) => ({ ...j, managed: true, source: 'Servix', user: 'root', lastRun: lastByJob.get(j.id) ?? null, nextRun: j.enabled ? nextRun(j.schedule, zone) : null })),
    ...foreign.map((l) => foreignJob(l, zone)),
  ];
  const now = Date.now();
  const day = runs.filter((r) => now - Date.parse(r.startedAt) < 86_400_000);
  // Seven calendar days in the host's zone, today last.
  const today = wallParts(zone, new Date(now));
  const dayStart = (back: number) => fromWall(zone, today.year, today.month, today.day - back).getTime();
  const daily7d = [6, 5, 4, 3, 2, 1, 0].map((back) => runs.filter((r) => Date.parse(r.startedAt) >= dayStart(back) && (back === 0 || Date.parse(r.startedAt) < dayStart(back - 1))).length);
  return {
    jobs,
    success24h: day.filter((r) => r.status === 'success').length,
    failed24h: day.filter((r) => r.status === 'failed').length,
    executions7d: daily7d.reduce((a, b) => a + b, 0),
    daily7d,
    cronRunning: !!daemon,
    cronDaemon: daemon,
    timeZone: zone,
  };
}

export async function jobRuns(jobId: string, limit: number): Promise<JobRun[]> {
  return (await readRuns()).filter((r) => r.jobId === jobId).slice(0, Math.min(500, Math.max(1, limit)));
}
