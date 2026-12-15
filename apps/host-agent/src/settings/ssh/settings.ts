// Author: RAUSHAN KUMAR CHAUDHARY
import { isIP } from 'node:net';
import type { SshConfig } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { changeSshdConfig } from './apply.js';
import { effectiveConfig } from './effective.js';
import { restartSsh } from './service.js';
import { setDirectives } from './sshd-config.js';
import { sshdBinary, SSHD_CONFIG, SSHD_DISTRO_DEFAULT, SSHD_ORIGINAL, sshdRun } from './status.js';

const yn = (v: unknown) => (v ? 'yes' : 'no');

/**
 * Port, listen address and authentication settings. Only the fields sent
 * change; turning off every way to log in is refused.
 */
export async function setSshSettings(b: Record<string, unknown>): Promise<SshConfig | null> {
  const cur = await effectiveConfig();
  const v: Record<string, string | string[] | null> = {};
  if (b.port !== undefined) {
    const p = Number(b.port);
    if (!Number.isInteger(p) || p < 1 || p > 65535) throw bad('INVALID_INPUT', 'Port must be 1–65535');
    const used = await hostCmd(['sh', '-c', `ss -Hltnp "( sport = :${p} )" 2>/dev/null | grep -v sshd | head -1`]);
    if (used.out.trim()) throw new AgentError(409, 'PORT_IN_USE', `Port ${p} is already used by another program`);
    v.Port = String(p);
  }
  if (b.listenAddress !== undefined) {
    const a = String(b.listenAddress).trim();
    if (a !== '' && a !== '0.0.0.0' && a !== '::' && !isIP(a)) throw bad('INVALID_INPUT', 'Listen address: an IP address of this server, or all interfaces');
    // All interfaces = no ListenAddress (sshd's default, and it works without IPv6).
    v.ListenAddress = a === '' || a === '0.0.0.0' || a === '::' ? null : a;
  }
  for (const [k, key] of [
    ['passwordAuthentication', 'PasswordAuthentication'],
    ['pubkeyAuthentication', 'PubkeyAuthentication'],
    ['permitEmptyPasswords', 'PermitEmptyPasswords'],
    ['usePam', 'UsePAM'],
  ] as const) {
    if (b[k] === undefined) continue;
    if (typeof b[k] !== 'boolean') throw bad('INVALID_INPUT', `${k} must be true or false`);
    v[key] = yn(b[k]);
  }
  if (b.challengeResponse !== undefined) {
    // KbdInteractiveAuthentication since OpenSSH 8.7; older releases know only the old name.
    const bin = await sshdBinary();
    const t = bin ? await sshdRun(bin, '-T') : null;
    v[t?.out.includes('kbdinteractiveauthentication') ? 'KbdInteractiveAuthentication' : 'ChallengeResponseAuthentication'] = yn(b.challengeResponse);
  }
  if (b.permitRootLogin !== undefined) {
    if (!['yes', 'no', 'prohibit-password', 'forced-commands-only'].includes(b.permitRootLogin as string)) throw bad('INVALID_INPUT', 'Invalid PermitRootLogin');
    v.PermitRootLogin = b.permitRootLogin as string;
  }
  if (b.maxAuthTries !== undefined) {
    const n = Number(b.maxAuthTries);
    if (!Number.isInteger(n) || n < 1 || n > 20) throw bad('INVALID_INPUT', 'Max auth tries: 1–20');
    v.MaxAuthTries = String(n);
  }
  const pw = b.passwordAuthentication ?? cur?.passwordAuthentication;
  const pk = b.pubkeyAuthentication ?? cur?.pubkeyAuthentication;
  const kbd = b.challengeResponse ?? cur?.challengeResponse;
  if (pw === false && pk === false && kbd === false) throw bad('LOCKOUT', 'Keep at least one way to log in (password, public key or keyboard-interactive)');
  if (!Object.keys(v).length) return cur;
  await changeSshdConfig((t) => setDirectives(t, v));
  return effectiveConfig();
}

/** Put back sshd_config as it was before Servix changed it (or the distro's default file). */
export async function resetSshdConfig(): Promise<{ ok: true }> {
  const src = (await hostStat(SSHD_ORIGINAL)) ? SSHD_ORIGINAL : (await hostStat(SSHD_DISTRO_DEFAULT)) ? SSHD_DISTRO_DEFAULT : null;
  if (!src) throw new AgentError(404, 'NO_DEFAULT', 'No original copy of sshd_config is available on this server');
  const before = (await hostRead(SSHD_CONFIG)) ?? '';
  await hostWrite(SSHD_CONFIG, (await hostRead(src)) ?? '');
  const bin = await sshdBinary();
  const t = bin ? await sshdRun(bin, '-t') : null;
  if (t && t.code !== 0) {
    await hostWrite(SSHD_CONFIG, before);
    throw new AgentError(422, 'SSHD_REJECTED', `The original file does not pass sshd -t: ${(t.err || t.out).trim()}`);
  }
  // Lines Servix switched off in included files come back too.
  await hostCmdOk(['sh', '-c', 'for f in /etc/ssh/sshd_config.d/*.conf; do [ -f "$f" ] && sed -i "s/^#servix-off //" "$f"; done; true']);
  await restartSsh();
  return { ok: true };
}
