// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { hostBackupOnce, hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { AgentError } from '../../http.js';
import { isUnraid, setIdent } from '../unraid.js';
import { includes, managedValues, toggleAdditive } from './sshd-config.js';
import { restartSsh } from './service.js';
import { sshdBinary, SSHD_CONFIG, SSHD_ORIGINAL, sshdRun } from './status.js';

/** Unraid keeps a copy of sshd_config on the flash drive when it has been customised. */
const UNRAID_COPY = '/boot/config/ssh/sshd_config';

async function includedFiles(text: string): Promise<string[]> {
  const pats = includes(text);
  if (!pats.length) return [];
  const r = await hostCmd(['sh', '-c', 'for p in "$@"; do for f in $p; do [ -f "$f" ] && echo "$f"; done; done', 'sh', ...pats]);
  return r.out.split('\n').filter(Boolean);
}

/**
 * Change sshd_config: the first change keeps a copy of the original, the result
 * is checked with `sshd -t` (and put back if sshd rejects it), then sshd
 * restarts so new logins use it. Existing sessions stay connected.
 */
export async function changeSshdConfig(mutate: (text: string) => string, opts: { restart?: boolean } = {}): Promise<void> {
  const bin = await sshdBinary();
  if (!bin) throw new AgentError(503, 'SSH_NOT_INSTALLED', 'The OpenSSH server is not installed on this server');
  const before = (await hostRead(SSHD_CONFIG)) ?? '';
  const after = mutate(before);
  if (after === before) return;
  await hostBackupOnce(SSHD_CONFIG, SSHD_ORIGINAL);
  // Port / ListenAddress in included files would add to ours.
  const managed = new Set(managedValues(after).keys());
  const others: { path: string; text: string }[] = [];
  for (const f of await includedFiles(after)) {
    const t = (await hostRead(f)) ?? '';
    const n = toggleAdditive(t, managed);
    if (n === t) continue;
    others.push({ path: f, text: t });
    await hostWrite(f, n);
  }
  await hostWrite(SSHD_CONFIG, after);
  const test = await sshdRun(bin, '-t');
  if (test.code !== 0) {
    await hostWrite(SSHD_CONFIG, before);
    for (const o of others) await hostWrite(o.path, o.text);
    throw new AgentError(422, 'SSHD_REJECTED', `sshd rejected the change, so it was not applied: ${(test.err || test.out).trim().split('\n').slice(-2).join(' ')}`);
  }
  if (await isUnraid()) {
    if (await hostStat(UNRAID_COPY)) await hostWrite(UNRAID_COPY, after);
    const port = managedValues(after).get('port')?.[0];
    if (port) await setIdent({ PORTSSH: port });
  }
  // Only a new port or address needs new listening sockets; anything else is read when sshd restarts.
  const listen = (t: string) => JSON.stringify(['port', 'listenaddress'].map((k) => managedValues(t).get(k) ?? []));
  try {
    if (opts.restart !== false) await restartSsh(listen(before) !== listen(after) || others.length > 0);
  } catch (e) {
    // SSH did not come back with the new file: the old one goes back, so the server is not left unreachable.
    await hostWrite(SSHD_CONFIG, before);
    for (const o of others) await hostWrite(o.path, o.text);
    await restartSsh(true).catch(() => undefined);
    throw e;
  }
}
