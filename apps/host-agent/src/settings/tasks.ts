// Author: RAUSHAN KUMAR CHAUDHARY
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { HostTask } from '@servix/types';
import { hostCmd } from '../host-cmd.js';
import { AgentError, notFound } from '../http.js';

const tasks = new Map<string, HostTask>();
const LOG_MAX = 256 * 1024;
/** On the host: one .json (what it is), .log (output) and .exit (exit code) per task. */
const DIR = '/var/lib/servix/tasks';
const ENV = 'export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin LANG=C LC_ALL=C DEBIAN_FRONTEND=noninteractive HOME=/root';

/**
 * Runs the task on the host, detached from this agent: as a transient systemd
 * unit where there is systemd, otherwise as a process moved out of the
 * agent container's control group and session. A task that restarts Docker
 * (a system upgrade, a docker-ce update) would otherwise be killed halfway,
 * together with the container that started it, and leave packages half
 * configured. Output and exit code go to files, so they outlive the agent too.
 *
 * $1 folder, $2 id, $3 script, $4 timeout in seconds, $5 JSON description.
 */
const LAUNCHER = `
d=$1; id=$2
mkdir -p "$d" && chmod 700 "$d" || exit 1
printf '%s' "$5" > "$d/$id.json"
: > "$d/$id.log"
run='${ENV}
if command -v timeout >/dev/null 2>&1; then timeout -k 15 "$3" sh -c "$2"; else sh -c "$2"; fi > "$1.log" 2>&1
echo $? > "$1.exit"'
if [ -d /run/systemd/system ] && command -v systemd-run >/dev/null 2>&1; then
  exec systemd-run --quiet --collect --unit "servix-task-$id" --description "Servix task" sh -c "$run" sh "$d/$id" "$3" "$4"
fi
for f in /sys/fs/cgroup/cgroup.procs /sys/fs/cgroup/*/cgroup.procs; do [ -w "$f" ] && echo $$ > "$f" 2>/dev/null; done
if command -v setsid >/dev/null 2>&1; then setsid sh -c "$run" sh "$d/$id" "$3" "$4" </dev/null >/dev/null 2>&1 &
else nohup sh -c "$run" sh "$d/$id" "$3" "$4" </dev/null >/dev/null 2>&1 & fi
`;

/** The task's output so far and its exit code once it has one. */
async function read(id: string): Promise<{ log: string; exit: number | null }> {
  const r = await hostCmd(['sh', '-c', `tail -c ${LOG_MAX} "$1.log" 2>/dev/null; printf '\\n\\036'; cat "$1.exit" 2>/dev/null`, 'sh', `${DIR}/${id}`], 15_000);
  const cut = r.out.lastIndexOf('\n\x1e');
  if (cut < 0) return { log: r.out, exit: null };
  const code = r.out.slice(cut + 2).trim();
  return { log: r.out.slice(0, cut), exit: /^\d+$/.test(code) ? Number(code) : null };
}

function watch(task: HostTask, timeoutMs: number) {
  const deadline = Date.parse(task.startedAt) + timeoutMs + 60_000;
  const timer = setInterval(() => {
    void read(task.id).then(({ log, exit }) => {
      if (task.state !== 'running') return clearInterval(timer);
      task.log = log;
      if (exit == null && Date.now() < deadline) return;
      clearInterval(timer);
      task.exitCode = exit;
      task.state = exit === 0 ? 'done' : 'failed';
      if (exit === 124) task.log += '\n[stopped: the task ran longer than allowed]';
      if (exit == null) task.log += '\n[no result: the task did not report an exit code]';
      task.finishedAt = new Date().toISOString();
      dropOldTaskLink();
    });
  }, 1500);
  timer.unref();
}

/**
 * A long host command (system upgrade, package install, backup) run in the
 * background; the page polls it. One task per title at a time. Finished tasks
 * stay a day.
 */
export function startHostTask(title: string, script: string, timeoutMs = 60 * 60_000): HostTask {
  for (const t of tasks.values()) if (t.title === title && t.state === 'running') throw new AgentError(409, 'TASK_RUNNING', `${title} is already running`);
  const task: HostTask = { id: randomUUID(), title, state: 'running', log: '', exitCode: null, startedAt: new Date().toISOString(), finishedAt: null };
  tasks.set(task.id, task);
  const meta = JSON.stringify({ id: task.id, title, startedAt: task.startedAt, timeoutMs });
  const child = spawn('nsenter', ['-t', process.env.HOST_TARGET_PID || '1', '-m', '-u', '-i', '-n', '-p', '--', 'sh', '-c', LAUNCHER, 'sh', DIR, task.id, script, String(Math.ceil(timeoutMs / 1000)), meta], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = '';
  child.stderr.on('data', (c: Buffer) => (err += c.toString('utf8')));
  const failed = (why: string) => {
    if (task.state !== 'running') return;
    Object.assign(task, { state: 'failed', log: `Could not start: ${why}`, finishedAt: new Date().toISOString() });
  };
  child.on('error', (e) => failed(e.message));
  // The launcher returns as soon as the task is detached; only then is there something to watch.
  child.on('close', (code) => (code === 0 ? watch(task, timeoutMs) : failed(err.trim() || `launcher exit ${code}`)));
  prune();
  return task;
}

/**
 * Work the agent does itself (not a shell script), followed the same way as a host task: the page polls it with
 * hostTask(). It lives in the agent's memory only — an agent restart loses it, unlike startHostTask.
 */
export function startAgentTask(title: string, work: (log: (line: string) => void) => Promise<void>): HostTask {
  for (const t of tasks.values()) if (t.title === title && t.state === 'running') throw new AgentError(409, 'TASK_RUNNING', `${title} is already running`);
  const task: HostTask = { id: randomUUID(), title, state: 'running', log: '', exitCode: null, startedAt: new Date().toISOString(), finishedAt: null };
  tasks.set(task.id, task);
  const log = (line: string) => {
    task.log = `${task.log}${line}\n`.slice(-LOG_MAX);
  };
  void work(log).then(
    () => Object.assign(task, { state: 'done', exitCode: 0, finishedAt: new Date().toISOString() }),
    (e: unknown) => {
      log(`Error: ${e instanceof Error ? e.message : String(e)}`);
      Object.assign(task, { state: 'failed', exitCode: 1, finishedAt: new Date().toISOString() });
    },
  );
  prune();
  return task;
}

function prune() {
  const cutoff = Date.now() - 86_400_000;
  for (const [id, t] of tasks) if (t.finishedAt && Date.parse(t.finishedAt) < cutoff) tasks.delete(id);
  // The files of tasks older than a week go too.
  void hostCmd(['sh', '-c', 'find "$1" -maxdepth 1 -type f -mtime +7 -delete 2>/dev/null; true', 'sh', DIR], 15_000);
}

/**
 * Called once at start-up: pick up the tasks of the last day from their files,
 * so a task that outlived an agent restart is still followed (and its page
 * still finds it). Safe to call again: whoever needs the restored tasks awaits it.
 */
export function restoreHostTasks(): Promise<void> {
  return (restored ??= restore().catch(() => undefined));
}
let restored: Promise<void> | null = null;

async function restore(): Promise<void> {
  const r = await hostCmd(['sh', '-c', 'for f in "$1"/*.json; do [ -f "$f" ] && { cat "$f"; echo; }; done 2>/dev/null; true', 'sh', DIR], 15_000);
  for (const line of r.out.split('\n').filter(Boolean)) {
    let m: { id?: string; title?: string; startedAt?: string; timeoutMs?: number };
    try {
      m = JSON.parse(line) as typeof m;
    } catch {
      continue;
    }
    if (!m.id || !m.title || !m.startedAt || tasks.has(m.id) || Date.now() - Date.parse(m.startedAt) > 86_400_000) continue;
    const { log, exit } = await read(m.id);
    const task: HostTask = { id: m.id, title: m.title, state: exit == null ? 'running' : exit === 0 ? 'done' : 'failed', log, exitCode: exit, startedAt: m.startedAt, finishedAt: exit == null ? null : m.startedAt };
    tasks.set(task.id, task);
    if (task.state === 'running') watch(task, m.timeoutMs ?? 60 * 60_000);
  }
  dropOldTaskLink();
}

/**
 * The move from the old name (from-techshan.sh) leaves /var/lib/techshan pointing at /var/lib/servix: the update
 * that made it ran as a task of the old agent, which writes its exit code there when it ends. Once no task runs, the
 * link has done its job.
 */
function dropOldTaskLink() {
  if ([...tasks.values()].some((t) => t.state === 'running')) return;
  void hostCmd(
    [
      'sh',
      '-c',
      '[ ! -L /var/lib/techshan ] || rm -f /var/lib/techshan; cg=/sys/fs/cgroup/system.slice/techshan-agent.service/cgroup.procs; if [ -f "$cg" ]; then xargs -r kill -HUP < "$cg" 2>/dev/null; sleep 1; [ ! -f "$cg" ] || xargs -r kill -KILL < "$cg" 2>/dev/null; fi; true',
    ],
    10_000,
  );
}

export function hostTask(id: string | null): HostTask {
  const t = id ? tasks.get(id) : undefined;
  if (!t) throw notFound('Task');
  return t;
}

/** The newest task of a title — also one started before the agent itself was restarted — or null. */
export async function latestTask(title: string): Promise<HostTask | null> {
  await restoreHostTasks();
  return [...tasks.values()].filter((t) => t.title === title).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null;
}

export const runningTask = (title: string) => [...tasks.values()].find((t) => t.title === title && t.state === 'running') ?? null;
