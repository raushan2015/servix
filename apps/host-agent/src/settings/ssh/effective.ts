// Author: RAUSHAN KUMAR CHAUDHARY
import type { PermitRootLogin, SshConfig } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { sshdBinary, sshdRun } from './status.js';

/** `sshd -T` output ("key value" lines, lower-case keys) → settings. Pure (tested). */
export function parseSshdT(text: string): SshConfig {
  const all = new Map<string, string[]>();
  for (const line of text.split('\n')) {
    const m = /^(\S+)\s+(.*)$/.exec(line.trim());
    if (m) all.set(m[1]!, [...(all.get(m[1]!) ?? []), m[2]!]);
  }
  const one = (k: string) => all.get(k)?.[0] ?? '';
  const yes = (k: string) => one(k) === 'yes';
  const list = (k: string) => (all.get(k) ?? []).flatMap((v) => v.split(/\s+/)).filter(Boolean);
  const prl = one('permitrootlogin');
  return {
    ports: list('port').map(Number).filter((n) => n > 0),
    listenAddresses: [...new Set(list('listenaddress').map((a) => a.replace(/:\d+$/, '').replace(/^\[(.*)\]$/, '$1')))],
    passwordAuthentication: yes('passwordauthentication'),
    pubkeyAuthentication: yes('pubkeyauthentication'),
    permitRootLogin: (prl === 'without-password' ? 'prohibit-password' : ['yes', 'no', 'prohibit-password', 'forced-commands-only'].includes(prl) ? prl : 'prohibit-password') as PermitRootLogin,
    permitEmptyPasswords: yes('permitemptypasswords'),
    challengeResponse: all.has('kbdinteractiveauthentication') ? yes('kbdinteractiveauthentication') : yes('challengeresponseauthentication'),
    usePam: all.has('usepam') ? yes('usepam') : null,
    maxAuthTries: Number(one('maxauthtries')) || 6,
    maxSessions: Number(one('maxsessions')) || 10,
    allowUsers: list('allowusers'),
    denyUsers: list('denyusers'),
    allowGroups: list('allowgroups'),
    denyGroups: list('denygroups'),
    authorizedKeysFile: list('authorizedkeysfile')[0] ?? '.ssh/authorized_keys',
  };
}

/** The daemon's effective configuration, as sshd itself resolves it. */
export async function effectiveConfig(): Promise<SshConfig | null> {
  const bin = await sshdBinary();
  if (!bin) return null;
  const r = await sshdRun(bin, '-T');
  return r.code === 0 && r.out.trim() ? parseSshdT(r.out) : null;
}

/** Why `sshd -T` fails (bad config, missing host keys). */
export async function configError(): Promise<string | null> {
  const bin = await sshdBinary();
  if (!bin) return null;
  const r = await sshdRun(bin, '-t');
  return r.code === 0 ? null : (r.err || r.out).trim().split('\n').slice(-2).join(' ') || 'sshd -t failed';
}
