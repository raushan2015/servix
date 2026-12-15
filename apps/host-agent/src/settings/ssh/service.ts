// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, SshServiceStatus } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostHasSystemd } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { serviceCtl } from '../service-ctl.js';
import { isUnraid, setIdent } from '../unraid.js';
import { SSH_UNITS, sshStatus } from './status.js';
import { installTool } from '../tools/actions.js';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Make sshd read its configuration again. On a socket-activated server systemd
 * owns the listening sockets: they are re-created only when the port or
 * address changed (`listenChanged`), because systemd refuses a socket that is
 * restarted more than a few times in ten seconds and SSH would stay down.
 * Throws when SSH is not listening afterwards.
 */
export async function restartSsh(listenChanged = true): Promise<void> {
  const s = await sshStatus();
  if (!s.unit) return;
  if (s.socketActivated && (await hostHasSystemd())) {
    const socket = `${s.unit}.socket`;
    if (!listenChanged) {
      // A running sshd is replaced; when none runs, the next connection starts one with the new file.
      await hostCmd(['systemctl', 'try-restart', `${s.unit}.service`], 30_000);
    } else {
      await hostCmd(['systemctl', 'daemon-reload'], 30_000);
      for (let attempt = 0; attempt < 3; attempt++) {
        // reset-failed also clears systemd's start-rate counter.
        await hostCmd(['systemctl', 'reset-failed', socket, `${s.unit}.service`]);
        if ((await hostCmd(['systemctl', 'restart', socket], 30_000)).code === 0) break;
        await wait(1500);
      }
    }
    if ((await hostCmd(['systemctl', 'is-active', '--quiet', socket])).code !== 0) {
      await hostCmd(['systemctl', 'reset-failed', socket, `${s.unit}.service`]);
      if ((await hostCmd(['systemctl', 'start', socket], 30_000)).code !== 0) throw new AgentError(500, 'SSH_NOT_LISTENING', 'The SSH server did not start listening again. Check it from the Services page before closing this session.');
    }
    return;
  }
  if (s.running || s.enabled) {
    if (!(await serviceCtl([s.unit, ...SSH_UNITS], 'restart'))) throw new AgentError(500, 'SSH_NOT_LISTENING', 'The SSH server did not restart. Check it from the Services page before closing this session.');
  }
}

/** start | stop | restart | enable (start + at boot) | disable (stop + not at boot). */
export async function sshServiceAction(action: unknown): Promise<SshServiceStatus> {
  if (!['start', 'stop', 'restart', 'enable', 'disable'].includes(action as string)) throw bad('INVALID_ACTION', 'start, stop, restart, enable or disable');
  const a = action as 'start' | 'stop' | 'restart' | 'enable' | 'disable';
  const s = await sshStatus();
  if (!s.installed || !s.unit) throw new AgentError(503, 'SSH_NOT_INSTALLED', 'The OpenSSH server is not installed on this server');
  if (s.socketActivated && (await hostHasSystemd()) && (a === 'stop' || a === 'disable')) {
    await hostCmd(['systemctl', a === 'disable' ? 'disable' : 'stop', '--now', `${s.unit}.socket`], 30_000);
  }
  const ok = await serviceCtl([s.unit, ...SSH_UNITS], a);
  if (!ok && a !== 'stop') throw new AgentError(422, 'SSH_ACTION_FAILED', `Could not ${a} the SSH service`);
  if (await isUnraid()) await setIdent({ USE_SSH: a === 'disable' || a === 'stop' ? 'no' : 'yes' });
  await wait(800);
  return sshStatus();
}

/** Install the OpenSSH server with the host's package manager (runs in the background). */
export const installSsh = (): Promise<HostTask> => installTool('ssh');
