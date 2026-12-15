// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readlink, rename, writeFile } from 'node:fs/promises';
import { join, posix } from 'node:path';
import type { BackupJobDef, HealthState, HostTask } from '@servix/types';
import { env } from '../../env.js';
import { host } from '../../fs-util.js';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostStat } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';
import { hostTask, restoreHostTasks, startHostTask } from '../tasks.js';
import { offsiteScript } from './dr.js';
import type { RealBackup } from './real.js';

/**
 * Servix's own backups: plain tar.gz archives, so they need nothing but
 * `tar` (every distribution has it) and can be restored by hand anywhere.
 * The agent keeps the schedule itself — no cron daemon or systemd required.
 */
export const DEFAULT_DESTINATION = '/var/backups/servix';
const FILE = () => join(env.stateDir, 'backup-jobs.json');
const ARCHIVE = /^([a-z0-9][a-z0-9-]*)-(\d{8})-(\d{6})\.tar\.gz$/;
/** No quotes, shell metacharacters or line breaks: paths travel inside a shell script. */
const PATH = /^\/[A-Za-z0-9_@%+=:,.\/ -]*$/;
const NEVER = /^\/(proc|sys|dev|run)(\/|$)/;

let cache: BackupJobDef[] | null = null;
/** Schedule slot each job last ran in ("2026-10-05" for daily…), so a slot runs once. */
const lastSlot = new Map<string, string>();

async function load(): Promise<BackupJobDef[]> {
  if (cache) return cache;
  try {
    cache = (JSON.parse(await readFile(FILE(), 'utf8')) as { jobs: BackupJobDef[] }).jobs ?? [];
  } catch {
    cache = [];
  }
  // A run that was in flight when the agent stopped: its task runs detached on the host, so pick it up again.
  for (const j of cache) {
    if (j.lastStatus !== 'Running') continue;
    const { id, lastTaskId } = j;
    if (lastTaskId) void restoreHostTasks().then(() => follow(id, lastTaskId));
    else Object.assign(j, { lastStatus: 'Failed', lastMessage: INTERRUPTED });
  }
  return cache;
}

const INTERRUPTED = 'Interrupted (the host agent restarted)';

function syncRunning(jobs: BackupJobDef[]): boolean {
  let changed = false;
  for (const j of jobs) {
    if (j.lastStatus !== 'Running' || !j.lastTaskId) continue;
    let t: HostTask | null;
    try {
      t = hostTask(j.lastTaskId);
    } catch {
      t = null;
    }
    if (!t || t.state === 'running') continue;
    Object.assign(j, {
      lastStatus: t.state === 'done' ? 'Success' : 'Failed',
      lastMessage: t.log.trim().split('\n').filter((l) => /Backup written|Off-site copy finished|failed|error|cannot/i.test(l)).pop() ?? '',
    });
    changed = true;
  }
  return changed;
}

/** Writes the task's result into its job once the task has ended. */
function follow(jobId: string, taskId: string) {
  const watch = setInterval(() => {
    let t: HostTask | null;
    try {
      t = hostTask(taskId);
    } catch {
      t = null;
    }
    if (t?.state === 'running') return;
    clearInterval(watch);
    void load().then((all) => {
      const j = all.find((x) => x.id === jobId);
      // A newer run of the job owns its status now.
      if (!j || j.lastTaskId !== taskId) return;
      Object.assign(j, { lastStatus: t?.state === 'done' ? 'Success' : 'Failed', lastMessage: t ? (t.log.trim().split('\n').filter((l) => /Backup written|Off-site copy finished|failed|error|cannot/i.test(l)).pop() ?? '') : INTERRUPTED });
      return save(all);
    });
  }, 1000);
  watch.unref();
}

async function save(jobs: BackupJobDef[]) {
  cache = jobs;
  await mkdir(env.stateDir, { recursive: true });
  await writeFile(`${FILE()}.tmp`, JSON.stringify({ jobs }, null, 2));
  await rename(`${FILE()}.tmp`, FILE());
}

export const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'backup';
const sq = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;

function cleanPath(v: unknown, what: string): string {
  if (typeof v !== 'string' || !PATH.test(v.trim()) || v.length > 400) throw bad('INVALID_INPUT', `${what}: an absolute path without quotes or special characters`);
  const p = posix.normalize(v.trim()).replace(/\/+$/, '') || '/';
  if (NEVER.test(p)) throw bad('INVALID_INPUT', `${p} cannot be used here`);
  return p;
}

async function check(body: Record<string, unknown>, existing?: BackupJobDef): Promise<BackupJobDef> {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,59}$/.test(name)) throw bad('INVALID_INPUT', 'Name: 1–60 letters, digits, spaces or . _ -');
  const sources = [...new Set((Array.isArray(body.sources) ? body.sources : []).map((s) => cleanPath(s, 'Source')))];
  if (!sources.length || sources.length > 20) throw bad('INVALID_INPUT', 'Choose 1–20 folders or files to back up');
  const destination = cleanPath(body.destination ?? DEFAULT_DESTINATION, 'Destination');
  if (destination === '/') throw bad('INVALID_INPUT', 'Choose a folder for the archives');
  for (const s of sources) {
    if (s === '/') throw bad('INVALID_INPUT', 'Back up folders, not the whole root (that would include the archives themselves and virtual file systems)');
    if (!(await hostStat(s))) throw bad('INVALID_INPUT', `${s} does not exist on this server`);
    if (destination === s || destination.startsWith(`${s}/`)) throw bad('INVALID_INPUT', `The destination is inside ${s}: each backup would contain the previous ones`);
  }
  const schedule = ['manual', 'hourly', 'daily', 'weekly', 'monthly'].includes(body.schedule as string) ? (body.schedule as BackupJobDef['schedule']) : 'manual';
  const time = typeof body.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(body.time) ? body.time : '03:00';
  const weekday = Number.isInteger(body.weekday) && (body.weekday as number) >= 0 && (body.weekday as number) <= 6 ? (body.weekday as number) : 0;
  const keep = Number.isInteger(body.keep) && (body.keep as number) >= 1 && (body.keep as number) <= 365 ? (body.keep as number) : 7;
  return { id: existing?.id ?? randomUUID(), name, sources, destination, schedule, time, weekday, keep, active: body.active !== false, lastRunAt: existing?.lastRunAt ?? null, lastStatus: existing?.lastStatus ?? 'Pending', lastMessage: existing?.lastMessage ?? '', lastTaskId: existing?.lastTaskId ?? null };
}

export async function listBackupJobs(): Promise<BackupJobDef[]> {
  const jobs = await load();
  if (syncRunning(jobs)) await save(jobs);
  return jobs;
}

/** The Dashboard's "Backup Status": how the active backup jobs stand. */
export async function backupHealth(): Promise<{ state: HealthState; value: string }> {
  const jobs = (await listBackupJobs()).filter((j) => j.active);
  if (!jobs.length) return { state: 'not_configured', value: 'Not Configured' };
  const failed = jobs.filter((j) => j.lastStatus === 'Failed').length;
  if (failed) return { state: 'critical', value: failed === jobs.length ? 'Last backup failed' : `${failed} of ${jobs.length} failed` };
  if (jobs.some((j) => j.lastStatus === 'Running')) return { state: 'ok', value: 'Running' };
  if (jobs.every((j) => j.lastStatus === 'Success')) return { state: 'ok', value: 'Healthy' };
  // Set up, and at least one has not written its first archive.
  return { state: 'warning', value: 'Not run yet' };
}

/** POST /v1/backup/jobs — create a job, or change the one with this id. */
export async function saveBackupJob(body: Record<string, unknown>): Promise<BackupJobDef> {
  const jobs = await load();
  const at = jobs.findIndex((j) => j.id === body.id);
  if (typeof body.id === 'string' && at < 0) throw notFound('Backup job');
  const job = await check(body, jobs[at]);
  if (jobs.some((j) => j.id !== job.id && slug(j.name) === slug(job.name) && j.destination === job.destination)) throw bad('ALREADY_EXISTS', 'Another job writes archives with this name to the same folder');
  // Start the schedule from the next slot: saving a 03:00 job in the afternoon must not run it right away.
  const now = await zoneNow();
  const s = slotFor(job, now);
  if (s) lastSlot.set(job.id, s);
  await save(at >= 0 ? jobs.map((j, i) => (i === at ? job : j)) : [...jobs, job]);
  return job;
}

export async function deleteBackupJob(id: unknown): Promise<{ ok: true }> {
  const jobs = await load();
  if (!jobs.some((j) => j.id === id)) throw notFound('Backup job');
  await save(jobs.filter((j) => j.id !== id));
  return { ok: true };
}

export async function setBackupJobActive(id: unknown, active: unknown): Promise<{ ok: true }> {
  const jobs = await load();
  const job = jobs.find((j) => j.id === id);
  if (!job) throw notFound('Backup job');
  job.active = active === true;
  await save(jobs);
  return { ok: true };
}

/** Write one archive now, then drop the oldest beyond `keep`. Runs as a background host task. */
export async function runBackupJob(id: unknown): Promise<HostTask> {
  const jobs = await load();
  const job = jobs.find((j) => j.id === id);
  if (!job) throw notFound('Backup job');
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
  const base = slug(job.name);
  const file = `${job.destination}/${base}-${stamp}.tar.gz`;
  const script = [
    'set -u',
    `mkdir -p ${sq(job.destination)} || exit 1`,
    // GNU tar can skip files that vanish while it reads and stay on one file system; BusyBox tar has neither option.
    'OPTS=""; tar --version 2>/dev/null | grep -q GNU && OPTS="--ignore-failed-read --warning=no-file-changed --one-file-system"',
    `echo "Archiving ${job.sources.join(', ')}"`,
    `tar $OPTS -czpf ${sq(`${file}.partial`)} -C / ${job.sources.map((s) => sq(s.replace(/^\//, ''))).join(' ')}`,
    'rc=$?',
    // GNU tar exits 1 when a file changed while it was read: the archive is still complete.
    `if [ "$rc" -gt 1 ]; then rm -f ${sq(`${file}.partial`)}; echo "tar failed (exit $rc)"; exit "$rc"; fi`,
    `mv -f ${sq(`${file}.partial`)} ${sq(file)} || exit 1`,
    `echo "Backup written: ${file} ($(du -h ${sq(file)} | cut -f1))"`,
    `ls -1t ${sq(job.destination)}/${base}-*.tar.gz 2>/dev/null | tail -n +${job.keep + 1} | while IFS= read -r old; do rm -f -- "$old" && echo "Removed old backup: $old"; done`,
    // Last, so a mirror also drops the archives just removed here.
    await offsiteScript(file, job.destination),
    'exit 0',
  ].join('\n');
  const task = startHostTask(`Backup: ${job.name}`, `{ ${script}\n} 2>&1`, 6 * 60 * 60_000);
  Object.assign(job, { lastRunAt: d.toISOString(), lastStatus: 'Running', lastMessage: '', lastTaskId: task.id });
  await save(jobs);
  follow(job.id, task.id);
  return task;
}

// ── Archives ────────────────────────────────────────────────────────────────

const destinations = async () => [...new Set([DEFAULT_DESTINATION, ...(await load()).map((j) => j.destination)])];

/** Every archive our jobs wrote (still listed after its job is deleted). */
export async function servixBackups(): Promise<RealBackup[]> {
  const out: RealBackup[] = [];
  const jobs = await load();
  for (const dir of await destinations()) {
    const r = await hostCmd(['sh', '-c', 'for f in "$1"/*.tar.gz; do [ -f "$f" ] && stat -c "%s|%Y|%n" "$f"; done 2>/dev/null', 'sh', dir], 15_000);
    for (const line of r.out.split('\n').filter(Boolean)) {
      const [size, mtime, ...rest] = line.split('|');
      const path = rest.join('|');
      const m = ARCHIVE.exec(path.split('/').pop() ?? '');
      if (!m) continue;
      const job = jobs.find((j) => slug(j.name) === m[1] && j.destination === dir);
      out.push({ id: path, name: `${job?.name ?? m[1]} (${path.split('/').pop()})`, type: 'Full', date: new Date(Number(mtime) * 1000).toISOString(), sizeBytes: Number(size), status: 'Success', source: 'servix' });
    }
  }
  return out;
}

/** An archive path the UI sent back: it must be one of ours, in one of our folders. */
async function ownArchive(id: string): Promise<string> {
  const p = posix.normalize(id);
  const dir = posix.dirname(p);
  if (!PATH.test(p) || !ARCHIVE.test(posix.basename(p)) || !(await destinations()).includes(dir)) throw bad('INVALID_INPUT', 'Not a Servix backup archive');
  if (!(await hostStat(p))) throw notFound('Backup archive');
  return p;
}

export async function deleteServixBackup(id: string): Promise<{ ok: true }> {
  const p = await ownArchive(id);
  const r = await hostCmd(['rm', '-f', '--', p], 15_000);
  if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `Could not delete ${p}: ${r.err.trim()}`);
  return { ok: true };
}

/** The folders one of our archives writes over: its job's own list, or — the job being gone — what the archive itself holds at its top. */
export async function servixRestoreItems(id: string): Promise<string[]> {
  const p = await ownArchive(id);
  const base = ARCHIVE.exec(posix.basename(p))![1];
  const job = (await load()).find((j) => slug(j.name) === base && j.destination === posix.dirname(p));
  if (job) return job.sources;
  const r = await hostCmd(['sh', '-c', `tar -tzf ${sq(p)} | cut -d/ -f1-2 | sort -u | head -n 40`], 120_000);
  return r.out.split('\n').map((l) => l.trim().replace(/\/$/, '')).filter(Boolean).map((l) => `/${l}`);
}

/** Put the archived files back where they came from (existing files are overwritten). */
export async function restoreServixBackup(id: string): Promise<HostTask> {
  const p = await ownArchive(id);
  return startHostTask(`Restore ${posix.basename(p)}`, `{ echo "Restoring ${p} to /"; tar -xzpf ${sq(p)} -C / && echo "Restore finished."; } 2>&1`, 6 * 60 * 60_000);
}

/** Read the newest archive end to end (gzip CRC and tar structure). */
export async function verifyNewestServixBackup(): Promise<{ ok: boolean; message: string } | null> {
  const newest = (await servixBackups()).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  if (!newest) return null;
  const r = await hostCmd(['sh', '-c', 'tar -tzf "$1" | wc -l', 'sh', newest.id], 30 * 60_000);
  const n = Number(r.out.trim());
  return r.code === 0 && n > 0 && !r.err.trim() ? { ok: true, message: `${posix.basename(newest.id)} is intact: ${n.toLocaleString('en-US')} entries read back.` } : { ok: false, message: `${posix.basename(newest.id)} is damaged: ${r.err.trim().split('\n').pop() ?? 'unreadable'}` };
}

// ── Schedule ────────────────────────────────────────────────────────────────

interface ZoneNow {
  ymd: string;
  hour: number;
  minute: number;
  weekday: number;
  day: number;
}

let zone: string | null = null;
/** The server's own time zone (the agent's container runs in UTC). */
async function hostZone(): Promise<string> {
  if (zone) return zone;
  const link = await readlink(host('/etc/localtime')).catch(() => '');
  const fromLink = /zoneinfo\/(.+)$/.exec(link)?.[1];
  const fromFile = (await hostRead('/etc/timezone'))?.trim();
  for (const z of [fromLink, fromFile, 'UTC']) {
    if (!z) continue;
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: z });
      return (zone = z);
    } catch {
      /* unknown zone name: try the next source */
    }
  }
  return 'UTC';
}

export async function zoneNow(): Promise<ZoneNow> {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: await hostZone(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  return { ymd: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute), weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday ?? 'Sun'), day: Number(parts.day) };
}

/** The schedule slot `now` falls in once the job's time has passed, else null. Pure (tested). */
export function slotFor(job: Pick<BackupJobDef, 'schedule' | 'time' | 'weekday'>, now: ZoneNow): string | null {
  const [h, m] = job.time.split(':').map(Number) as [number, number];
  const passed = now.hour > h || (now.hour === h && now.minute >= m);
  if (job.schedule === 'hourly') return now.minute >= m ? `${now.ymd}T${now.hour}` : null;
  if (job.schedule === 'daily') return passed ? now.ymd : null;
  if (job.schedule === 'weekly') return passed && now.weekday === job.weekday ? now.ymd : null;
  if (job.schedule === 'monthly') return passed && now.day === 1 ? now.ymd.slice(0, 7) : null;
  return null;
}

async function tick() {
  const now = await zoneNow();
  for (const job of await load()) {
    if (!job.active || job.lastStatus === 'Running') continue;
    const s = slotFor(job, now);
    if (!s || lastSlot.get(job.id) === s) continue;
    lastSlot.set(job.id, s);
    await runBackupJob(job.id).catch(() => undefined);
  }
}

/** Called once at start-up. Slots already due at that moment are skipped, not replayed. */
export function startBackupScheduler() {
  void (async () => {
    zone = null;
    const now = await zoneNow();
    for (const job of await load()) {
      const s = slotFor(job, now);
      if (s) lastSlot.set(job.id, s);
    }
    setInterval(() => void tick().catch(() => undefined), 30_000).unref();
  })();
}
