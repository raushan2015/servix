// Author: RAUSHAN KUMAR CHAUDHARY
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';

/** Milliseconds between TERM and KILL when the time is up. */
const GRACE = 5000;

/**
 * Start a program in a process group of its own and stop the whole group when its time is up: the shell and
 * everything it started (`tail -f`, the other end of a pipe, a script's children). Node's own `timeout` signals
 * the first process only, and what that one started would run on as root with nobody reading it. TERM first, KILL
 * a few seconds later for what did not listen. A program that leaves the group on purpose (a daemon, `setsid`)
 * is not followed. `timedOut()` says whether the end came from here.
 */
export function spawnGroup(command: string, args: string[], o: { env: Record<string, string>; timeoutMs: number; graceMs?: number }): { child: ChildProcessWithoutNullStreams; timedOut: () => boolean } {
  const child = spawn(command, args, { env: o.env, detached: true });
  let timedOut = false;
  const signal = (s: NodeJS.Signals) => {
    try {
      if (child.pid) process.kill(-child.pid, s);
    } catch {
      /* nobody of the group is left */
    }
  };
  const timer = setTimeout(() => {
    timedOut = true;
    signal('SIGTERM');
    // Sent even when the first process is gone by then: the group's number is not given to anyone else while one of the group lives.
    setTimeout(() => signal('SIGKILL'), o.graceMs ?? GRACE).unref();
  }, o.timeoutMs);
  child.on('close', () => clearTimeout(timer));
  child.on('error', () => clearTimeout(timer));
  return { child, timedOut: () => timedOut };
}
