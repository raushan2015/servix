// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomUUID } from 'node:crypto';
import { HERMES_RUN_USER, type CliToolDefinition, type HeadlessOptions } from '@servix/ai';
import type { RuntimeDetection } from '@servix/types';
import { env as agentEnv } from '../env.js';
import { AgentError } from '../http.js';
import { deleteHermesChatSession, ensureHermesUserProfile, getHermesChatSession, setHermesChatSession } from './hermes.js';
import { hermesBaseDir, runtimeEnv } from './paths.js';
import { prepareServerMcp } from './server-mcp-setup.js';
import { startServerRelay, type RelayTool, type ServerRelay } from './server-relay.js';
import type { Target } from './target.js';

/**
 * An answer of AI Chat: an agent CLI the person is signed in to, run once without a terminal, on the server.
 * The agent keeps the output lines and the exit code; the API reads them as they arrive, together with the
 * calls the CLI makes to the server tools, which wait here until the API has answered them.
 */
export interface RunInfo {
  id: string;
  orgId: string;
  state: 'running' | 'exited' | 'cancelled';
  exitCode: number | null;
  startedAt: string;
  finishedAt: string | null;
  lineCount: number;
}

interface Run extends RunInfo {
  lines: string[];
  target: Target;
  pidFile: string;
  /** The run's server tools (null when they could not be set up). */
  relay: ServerRelay | null;
}

const runs = new Map<string, Run>();
const MAX_LINES = 50_000;
const MAX_LINE = 256 * 1024;
const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

/** Where a run leaves the number of its process. Named after this agent's own state folder: two agents on one machine (an install and a development stack) never take each other's runs for their own. */
const PID_PREFIX = `/tmp/servix-run-${createHash('sha256').update(agentEnv.stateDir).digest('hex').slice(0, 8)}-`;

/** The folder answers are written from: nothing of the server's own lies in it, and what a CLI leaves behind stays out of the way. */
export const chatDir = (home: string) => `${home}/.servix/chat`;

export async function startRun(o: {
  orgId: string;
  userId?: string;
  chatId?: string;
  turnPrompt?: string;
  target: Target;
  home: string;
  d: RuntimeDetection;
  tool: CliToolDefinition;
  headless: HeadlessOptions;
  maxSeconds: number;
  tools: RelayTool[];
}): Promise<RunInfo> {
  const headless = o.tool.headless;
  if (!headless) throw new AgentError(400, 'INVALID_INPUT', `${o.tool.name} does not answer in AI Chat`);
  const isHermes = o.tool.key === 'hermes';
  const dir = isHermes ? `${hermesBaseDir(o.d.os.family)}/chat` : chatDir(o.home);
  const id = randomUUID();
  const pidFile = `${PID_PREFIX}${id}.pid`;
  const early: string[] = [];

  let profile: string | undefined;
  let existingSession: string | null = null;
  if (isHermes && o.userId && o.chatId) {
    profile = await ensureHermesUserProfile(o.target, o.d, o.home, o.orgId, o.userId).catch((e: unknown) => {
      early.push(`[servix] profile setup note: ${e instanceof Error ? e.message : String(e)}`);
      return undefined;
    });
    if (profile) {
      existingSession = await getHermesChatSession(o.target, o.d, o.orgId, o.userId, o.chatId).catch(() => null);
    }
  }

  const mcp = await prepareServerMcp(o.target, o.d, o.home, o.tool, dir, (s) => early.push(s), profile);
  const relay = await startServerRelay(o.target, id, o.tools, o.maxSeconds, (s) => early.push(s), isHermes ? HERMES_RUN_USER : undefined);
  const effectiveHeadless: HeadlessOptions = {
    ...o.headless,
    ...(existingSession && o.turnPrompt ? { prompt: o.turnPrompt } : {}),
    ...(profile && { profile }),
    ...(existingSession && { resumeSessionId: existingSession }),
    ...(mcp.configPath && { mcpConfigPath: mcp.configPath }),
    mcpServers: mcp.servers,
  };
  const argv = headless(effectiveHeadless);
  // The conversation goes to the CLI on its standard input: not into this script or the CLI's arguments, where `ps` would show it.
  const input = o.tool.headlessInput?.(effectiveHeadless);
  const prepDir = isHermes
    ? `mkdir -p ${q(dir)} && chmod 700 ${q(dir)} && (id -u ${HERMES_RUN_USER} >/dev/null 2>&1 && chown ${HERMES_RUN_USER} ${q(dir)} || true)`
    : `mkdir -p ${q(dir)}`;
  // $$ is the shell that `exec`s the CLI, so the file holds the CLI's own pid (for cancel).
  const script = `echo $$ > ${q(pidFile)}; ${prepDir} && cd ${q(dir)} && exec timeout -s TERM -k 10 ${Math.max(60, Math.floor(o.maxSeconds))} ${argv.map(q).join(' ')}${input === undefined ? ' < /dev/null' : ''}`;
  const run: Run = { id, orgId: o.orgId, state: 'running', exitCode: null, startedAt: new Date().toISOString(), finishedAt: null, lineCount: early.length, lines: [...early], target: o.target, pidFile, relay };
  runs.set(id, run);

  let partial = '';
  let capturedSessionId: string | null = existingSession;
  const captureSession = (line: string) => {
    if (!isHermes || !line.startsWith('{')) return;
    try {
      const parsed = JSON.parse(line) as { session_id?: unknown };
      if (typeof parsed.session_id === 'string' && /^[A-Za-z0-9._-]{1,128}$/.test(parsed.session_id)) {
        capturedSessionId = parsed.session_id;
      }
    } catch {
      /* ignore non-JSON lines */
    }
  };
  const push = (line: string) => {
    captureSession(line);
    if (run.lines.length >= MAX_LINES) return;
    run.lines.push(line.length > MAX_LINE ? line.slice(0, MAX_LINE) : line);
    run.lineCount = run.lines.length;
  };
  const env = { ...runtimeEnv(o.d.toolsDir, o.home), ...o.tool.headlessEnv?.(o.home), SERVIX_RUN_ID: id, CI: '1' };
  void o.target
    .exec(script, {
      env,
      ...(input !== undefined && { input: Buffer.from(input, 'utf8') }),
      timeoutMs: (o.maxSeconds + 120) * 1000,
      onOutput: (chunk) => {
        const parts = (partial + chunk).split('\n');
        partial = parts.pop() ?? '';
        for (const p of parts) push(p.replace(/\r$/, ''));
      },
    })
    .then(async (r) => {
      if (partial) push(partial);
      run.exitCode = r.code;
      if (isHermes && o.userId && o.chatId) {
        if (r.code === 0 && capturedSessionId) {
          await setHermesChatSession(o.target, o.d, o.orgId, o.userId, o.chatId, capturedSessionId).catch(() => undefined);
        } else if (r.code !== 0 && existingSession) {
          await deleteHermesChatSession(o.target, o.d, o.chatId, o.orgId, o.userId).catch(() => undefined);
        }
      }
    })
    .catch((e: unknown) => {
      push(`[servix] run failed: ${e instanceof Error ? e.message : String(e)}`);
      run.exitCode = 1;
    })
    .finally(() => {
      if (run.state === 'running') run.state = 'exited';
      run.finishedAt = new Date().toISOString();
      void o.target.exec(`rm -f ${q(pidFile)}`, { timeoutMs: 10_000 }).catch(() => undefined);
      void relay?.stop();
    });
  return info(run);
}

const info = (r: Run): RunInfo => ({ id: r.id, orgId: r.orgId, state: r.state, exitCode: r.exitCode, startedAt: r.startedAt, finishedAt: r.finishedAt, lineCount: r.lineCount });

function get(id: string, orgId: string): Run {
  const r = runs.get(id);
  if (!r || r.orgId !== orgId) throw new AgentError(404, 'NOT_FOUND', 'Run not found');
  return r;
}

/** New output since line `since`, the run's state, and the tool calls that wait for an answer. Finished runs are kept for a day. */
export function runLines(id: string, orgId: string, since: number) {
  const cutoff = Date.now() - 24 * 3600_000;
  for (const [k, r] of runs) if (r.finishedAt && Date.parse(r.finishedAt) < cutoff) runs.delete(k);
  const r = get(id, orgId);
  const from = Math.max(0, Math.min(since, r.lines.length));
  const lines = r.lines.slice(from, from + 2000);
  return { ...info(r), lines, next: from + lines.length, calls: r.state === 'running' ? (r.relay?.pending() ?? []) : [] };
}

/** The API's answer to a tool call of a run. */
export async function answerRunCall(id: string, orgId: string, key: string, text: string, isError: boolean) {
  return { ok: (await get(id, orgId).relay?.answer(key, text, isError)) ?? false };
}

/** Stop a run: TERM to the CLI and what it started (`timeout` leads a process group of its own; busybox's does not, then the CLI alone), KILL ten seconds later to whoever is still there. */
export async function cancelRun(id: string, orgId: string) {
  const r = get(id, orgId);
  if (r.state !== 'running') return info(r);
  r.state = 'cancelled';
  const pid = `$(cat ${q(r.pidFile)} 2>/dev/null)`;
  await r.target.exec(`p=${pid}; [ -n "$p" ] || exit 0; kill -TERM -- "-$p" 2>/dev/null || kill -TERM "$p" 2>/dev/null; sleep 10; kill -KILL -- "-$p" 2>/dev/null; kill -KILL "$p" 2>/dev/null; true`, { timeoutMs: 30_000 });
  return info(r);
}

/** The API started again: it follows none of the answers that were being written, so each of their runs is stopped. */
export async function cancelAllRuns() {
  const running = [...runs.values()].filter((r) => r.state === 'running');
  await Promise.all(running.map((r) => cancelRun(r.id, r.orgId).catch(() => undefined)));
  return { stopped: running.length };
}

/**
 * This agent started again: the runs of the one before are in nobody's memory, but each left the number of its
 * process in a file. Whatever of them still runs — a CLI as root with nobody reading it — is stopped with what it
 * started. Only a process that still is what the file was written for (`timeout`, which leads the run) is touched:
 * a number may have gone to another program since.
 */
export async function stopOrphanedRuns(target: Target): Promise<number> {
  const r = await target.exec(orphanScript(PID_PREFIX, 10), { timeoutMs: 60_000 });
  return Number(r.output.trim().split('\n').at(-1)) || 0;
}

/** The shell lines of stopOrphanedRuns: TERM to each run's group, KILL `graceSeconds` later to what is still there; prints how many were stopped. */
export const orphanScript = (prefix: string, graceSeconds: number) => `n=0; pids=""
for f in ${prefix}*.pid; do
  [ -f "$f" ] || continue
  p=$(cat "$f" 2>/dev/null); rm -f "$f"
  case "$p" in ''|*[!0-9]*) continue ;; esac
  [ "$(cat /proc/$p/comm 2>/dev/null)" = timeout ] || continue
  kill -TERM -- "-$p" 2>/dev/null || kill -TERM "$p" 2>/dev/null
  pids="$pids $p"; n=$((n + 1))
done
[ -z "$pids" ] || { sleep ${graceSeconds}; for p in $pids; do [ "$(cat /proc/$p/comm 2>/dev/null)" = timeout ] || continue; kill -KILL -- "-$p" 2>/dev/null; kill -KILL "$p" 2>/dev/null; done; }
echo "$n"`;
