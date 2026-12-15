// Author: RAUSHAN KUMAR CHAUDHARY
import type { ExecResult } from '@servix/types';
import { bad } from './http.js';
import { checkPath } from './files/paths.js';
import { spawnGroup } from './spawn-group.js';

const MAX = 256 * 1024;

/**
 * Run one shell command on the host (all host namespaces via nsenter into
 * PID 1), in a folder inside the allowed roots. Non-interactive, 60 s limit.
 */
export function hostExec(command: unknown, cwdRaw: unknown): Promise<ExecResult> {
  if (typeof command !== 'string' || !command.trim() || command.length > 4000) throw bad('INVALID_INPUT', 'Enter a command');
  const { path: cwd } = checkPath(cwdRaw);
  return new Promise((resolve) => {
    const { child, timedOut } = spawnGroup('nsenter', ['-t', '1', '-m', '-u', '-i', '-n', '-p', '--', '/bin/sh', '-c', `cd "$0" && ${command}`, cwd], {
      env: { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', HOME: '/root', TERM: 'dumb' },
      timeoutMs: 60_000,
    });
    let out = '';
    const add = (c: Buffer) => {
      out += c.toString('utf8');
      if (out.length > MAX * 2) out = out.slice(-MAX);
    };
    child.stdout.on('data', add);
    child.stderr.on('data', add);
    child.on('close', (code, signal) => {
      const stopped = timedOut() ? (signal ?? 'SIGTERM') : signal;
      resolve({ exitCode: stopped ? null : code, output: (stopped ? `${out}\n[stopped: ${stopped} — 60 s limit]` : out).slice(-MAX), truncated: out.length > MAX });
    });
    child.on('error', (e) => resolve({ exitCode: null, output: `Could not start the shell: ${e.message}`, truncated: false }));
  });
}
