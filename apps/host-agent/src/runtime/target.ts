// Author: RAUSHAN KUMAR CHAUDHARY
import { AgentError } from '../http.js';
import { spawnGroup } from '../spawn-group.js';

export interface ExecOptions {
  env?: Record<string, string>;
  timeoutMs?: number;
  /** Streams combined stdout/stderr as it arrives. */
  onOutput?: (chunk: string) => void;
  /** Written to the script's standard input. */
  input?: Buffer;
}

export interface ExecResult {
  code: number;
  output: string;
}

/** Where shell scripts are run: the server itself. */
export interface Target {
  kind: 'host';
  /** Human label for logs. */
  label: string;
  exec(script: string, o?: ExecOptions): Promise<ExecResult>;
}

const MAX = 512 * 1024;
const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;
/** `export K='v'` lines — values are quoted, keys are checked. */
export function exports(vars: Record<string, string> = {}): string {
  return Object.entries(vars)
    .map(([k, v]) => {
      if (!/^[A-Z_][A-Z0-9_]*$/.test(k)) throw new AgentError(400, 'INVALID_INPUT', `Bad variable name ${k}`);
      return `export ${k}=${q(v)}\n`;
    })
    .join('');
}

function collect(onOutput?: (c: string) => void) {
  let out = '';
  return {
    add(c: string) {
      out = (out + c).slice(-MAX);
      onOutput?.(c);
    },
    get: () => out,
  };
}

/** The server itself: all host namespaces through PID 1, as root. */
export function hostTarget(): Target {
  return {
    kind: 'host',
    label: 'this server',
    exec: (script, o = {}) =>
      new Promise((resolve) => {
        const { child, timedOut } = spawnGroup('nsenter', ['-t', '1', '-m', '-u', '-i', '-n', '-p', '--', '/bin/sh', '-c', exports(o.env) + script], {
          env: { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', HOME: '/root', TERM: 'dumb', LANG: 'C.UTF-8' },
          timeoutMs: o.timeoutMs ?? 15 * 60_000,
        });
        const out = collect(o.onOutput);
        child.stdout.on('data', (c: Buffer) => out.add(c.toString('utf8')));
        child.stderr.on('data', (c: Buffer) => out.add(c.toString('utf8')));
        child.stdin.on('error', () => undefined);
        child.stdin.end(o.input);
        child.on('error', (e) => resolve({ code: 127, output: out.get() + `\n${e.message}` }));
        child.on('close', (code, signal) => resolve({ code: timedOut() ? 124 : (code ?? (signal ? 124 : 1)), output: out.get() + (timedOut() || signal === 'SIGTERM' ? '\n[timed out]' : '') }));
      }),
  };
}
