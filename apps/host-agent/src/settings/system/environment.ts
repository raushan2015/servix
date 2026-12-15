// Author: RAUSHAN KUMAR CHAUDHARY
import type { EnvironmentSettings, EnvVar } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';
import { bad } from '../../http.js';
import { removeShellVar, setShellVar, shellVars } from '../shell-vars.js';

const FILE = '/etc/environment';
const SECRET = /pass|secret|token|key|auth|credential|cookie|session|private|signature|salt|dsn|database_url/i;
export const MASK = '••••••••';
const KEY = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;

const toVar = (key: string, value: string): EnvVar => (SECRET.test(key) ? { key, value: MASK, masked: true } : { key, value, masked: false });

export async function environmentSettings(): Promise<EnvironmentSettings> {
  const file = Object.entries(shellVars((await hostRead(FILE)) ?? '')).map(([k, v]) => toVar(k, v));
  // A root login shell's environment (su -l applies /etc/environment, profile and PAM).
  let r = await hostCmd(['su', '-l', 'root', '-c', 'env'], 15_000);
  if (r.code !== 0) r = await hostCmd(['env', '-i', 'HOME=/root', 'USER=root', 'LOGNAME=root', 'SHELL=/bin/sh', 'TERM=xterm-256color', '/bin/sh', '-lc', 'env'], 15_000);
  const login = r.out
    .split('\n')
    .map((l) => /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(l))
    .filter((m): m is RegExpExecArray => !!m && !['_', 'SHLVL', 'PWD', 'OLDPWD'].includes(m[1]!))
    .map((m) => toVar(m[1]!, m[2]!))
    .sort((a, b) => a.key.localeCompare(b.key));
  return { file, login };
}

/** Replace /etc/environment's variables; a masked value sent back unchanged keeps the stored one. Comments stay. */
export async function setEnvironment(body: unknown): Promise<{ ok: true }> {
  if (!Array.isArray(body) || body.length > 200) throw bad('INVALID_INPUT', 'vars: up to 200 entries');
  const text = (await hostRead(FILE)) ?? '';
  const cur = shellVars(text);
  const next = new Map<string, string>();
  for (const e of body as { key?: unknown; value?: unknown }[]) {
    const key = typeof e.key === 'string' ? e.key.trim() : '';
    const value = typeof e.value === 'string' ? e.value : '';
    if (!KEY.test(key)) throw bad('INVALID_INPUT', `Invalid variable name: ${key || '(empty)'}`);
    if (/[\n\r\0]/.test(value) || value.length > 4096) throw bad('INVALID_INPUT', `${key}: one line, at most 4096 characters`);
    if (next.has(key)) throw bad('INVALID_INPUT', `${key} is listed twice`);
    next.set(key, value === MASK && key in cur ? cur[key]! : value);
  }
  let out = text;
  for (const k of Object.keys(cur)) if (!next.has(k)) out = removeShellVar(out, k);
  for (const [k, v] of next) out = setShellVar(out, k, v, { quoteAlways: true });
  await hostWrite(FILE, out.endsWith('\n') ? out : `${out}\n`);
  return { ok: true };
}
