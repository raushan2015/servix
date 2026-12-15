// Author: RAUSHAN KUMAR CHAUDHARY
import { AgentError } from './http.js';
import { spawnGroup } from './spawn-group.js';

export interface CmdResult {
  code: number | null;
  out: string;
  err: string;
}

const MAX = 4 * 1024 * 1024;

/**
 * Run one program on the host (init's namespaces via nsenter), with an argv —
 * never through a shell — so device paths and labels can't inject commands.
 * HOST_TARGET_PID lets tests aim at a throwaway container instead of the host.
 */
export function hostCmd(args: string[], timeout = 30_000, input?: string, target?: string): Promise<CmdResult> {
  const pid = target || process.env.HOST_TARGET_PID || '1';
  return new Promise((resolve) => {
    const { child, timedOut } = spawnGroup('nsenter', ['-t', pid, '-m', '-u', '-i', '-n', '-p', '--', ...args], {
      env: { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', LANG: 'C', LC_ALL: 'C' },
      timeoutMs: timeout,
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (c: Buffer) => {
      if (out.length < MAX) out += c.toString('utf8');
    });
    child.stderr.on('data', (c: Buffer) => {
      if (err.length < MAX) err += c.toString('utf8');
    });
    child.on('close', (code, signal) => {
      const stopped = timedOut() ? (signal ?? 'SIGTERM') : signal;
      resolve({ code: stopped ? null : code, out, err: stopped ? `${err}\n[stopped: ${stopped}]` : err });
    });
    child.on('error', (e) => resolve({ code: null, out: '', err: e.message }));
    // Secrets (passwords) travel on stdin, never in argv where `ps` could see them.
    // A program that exits without reading stdin closes the pipe (EPIPE) — harmless, and must never crash the agent.
    child.stdin.on('error', () => undefined);
    child.stdin.end(input ?? '');
  });
}

/** Run and require success; the tool's own error text becomes the message. */
export async function hostCmdOk(args: string[], timeout?: number, input?: string, target?: string): Promise<string> {
  const r = await hostCmd(args, timeout, input, target);
  if (r.code !== 0) {
    // nsenter's own words for a missing program say nothing to the person reading the page.
    if (/failed to execute [^:]+: No such file or directory/.test(r.err)) throw new AgentError(422, 'TOOL_MISSING', `${args[0]} is not installed on this server`);
    const why = (r.err || r.out).trim().split('\n').filter(Boolean).slice(-3).join(' ');
    throw new AgentError(422, 'COMMAND_FAILED', `${args[0]} failed${why ? `: ${why}` : ''}`);
  }
  return r.out;
}
