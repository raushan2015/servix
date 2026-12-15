// Author: RAUSHAN KUMAR CHAUDHARY
import type { AutomationCapabilities, AutomationInterpreterInfo, AutomationLanguage } from '@servix/types';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';

const INTERPRETER_CANDIDATES: Record<AutomationLanguage, { label: string; bins: string[]; versionArgs: string[] }> = {
  sh: { label: 'POSIX Shell (sh)', bins: ['/bin/sh', '/usr/bin/sh', 'sh'], versionArgs: [] },
  bash: { label: 'Bash', bins: ['/bin/bash', '/usr/bin/bash', 'bash'], versionArgs: ['--version'] },
  python3: { label: 'Python 3', bins: ['/usr/bin/python3', '/usr/local/bin/python3', 'python3'], versionArgs: ['--version'] },
  node: {
    label: 'Node.js',
    bins: ['/opt/servix/node/bin/node', '/usr/bin/node', '/usr/local/bin/node', 'node'],
    versionArgs: ['--version'],
  },
};

const CRON_DAEMONS = ['cron', 'crond', 'cronie', 'dcron', 'fcron'] as const;

export async function resolveInterpreter(
  language: AutomationLanguage,
  ops: AutomationHostOps = defaultHostOps,
): Promise<AutomationInterpreterInfo> {
  const spec = INTERPRETER_CANDIDATES[language];
  const probe = await ops.cmd([
    'sh',
    '-c',
    'for b in "$@"; do if [ "${b#/}" != "$b" ]; then if [ -x "$b" ]; then echo "$b"; exit 0; fi; else p=$(command -v "$b" 2>/dev/null || true); if [ -n "$p" ] && [ -x "$p" ]; then echo "$p"; exit 0; fi; fi; done; exit 1',
    'sh',
    ...spec.bins,
  ]);
  const path = probe.code === 0 ? probe.out.trim().split('\n')[0] || null : null;
  if (!path) {
    return { language, label: spec.label, path: null, version: null, available: false };
  }
  let version: string | null = null;
  if (spec.versionArgs.length > 0) {
    const v = await ops.cmd([path, ...spec.versionArgs], 5_000);
    const firstLine = (v.out || v.err).trim().split('\n')[0]?.trim();
    if (firstLine) version = firstLine.slice(0, 80);
  } else {
    version = 'POSIX sh';
  }
  return { language, label: spec.label, path, version, available: true };
}

export async function detectCronDaemon(ops: AutomationHostOps = defaultHostOps): Promise<string | null> {
  for (const name of CRON_DAEMONS) {
    if (await ops.processRunning(name)) return name;
  }
  return null;
}

/**
 * Parses `/etc/passwd` into allowlisted execution accounts across Linux distributions.
 * Always includes `root`, the `servix` service user when present, `nobody` when present,
 * and regular non-system login users (`uid >= 1000 && uid < 65534`) with a valid shell.
 */
export function parseAllowedUsers(passwdText: string): { allowedUsers: string[]; defaultRunAs: string } {
  const allowed = new Set<string>();
  const servicePreferred = new Set<string>();
  const nologinRe = /(?:^|\/)(?:nologin|false)$/;

  for (const raw of passwdText.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(':');
    if (parts.length < 7) continue;
    const name = parts[0]!;
    const uid = Number(parts[2]);
    const shell = parts[6] ?? '';
    if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(name) || !Number.isInteger(uid)) continue;
    if (name === 'root') {
      allowed.add('root');
    } else if (name === 'servix' || name === 'nobody') {
      allowed.add(name);
      servicePreferred.add(name);
    } else if (uid >= 1000 && uid < 65534 && !nologinRe.test(shell)) {
      allowed.add(name);
    }
  }

  if (!allowed.size) allowed.add('root');
  const sorted = [...allowed].sort((a, b) => {
    const rank = (u: string) => (u === 'servix' ? 0 : u === 'nobody' ? 1 : u === 'root' ? 2 : 3);
    const diff = rank(a) - rank(b);
    return diff !== 0 ? diff : a.localeCompare(b);
  });
  const defaultRunAs = servicePreferred.has('servix')
    ? 'servix'
    : servicePreferred.has('nobody')
      ? 'nobody'
      : 'root';
  return { allowedUsers: sorted, defaultRunAs };
}

export async function detectCapabilities(ops: AutomationHostOps = defaultHostOps): Promise<AutomationCapabilities> {
  const [sh, bash, python3, node, shellcheckRes, cronDaemon, systemdAvailable, timeZone, passwdText] = await Promise.all([
    resolveInterpreter('sh', ops),
    resolveInterpreter('bash', ops),
    resolveInterpreter('python3', ops),
    resolveInterpreter('node', ops),
    ops.cmd(['sh', '-c', 'command -v shellcheck >/dev/null 2>&1'], 5_000),
    detectCronDaemon(ops),
    ops.hasSystemd(),
    ops.timeZone(),
    ops.read('/etc/passwd'),
  ]);
  const { allowedUsers, defaultRunAs } = parseAllowedUsers(passwdText ?? '');
  return {
    interpreters: [sh, bash, python3, node],
    shellcheckAvailable: shellcheckRes.code === 0,
    cronRunning: Boolean(cronDaemon),
    cronDaemon,
    systemdAvailable,
    timeZone,
    defaultRunAs,
    allowedUsers,
  };
}
