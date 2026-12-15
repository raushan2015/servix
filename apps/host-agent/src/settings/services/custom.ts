// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostService } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { CUSTOM_MARK, initSystem } from './init.js';
import { findService, forgetServices } from './list.js';

const NAME = /^[a-z0-9][a-z0-9_.-]{0,62}$/;
const line = (v: unknown, max: number, what: string, required = false) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if ((required && !s) || s.length > max || /[\n\r]/.test(s)) throw bad('INVALID_INPUT', `${what}: one line, up to ${max} characters`);
  return s;
};

/** A unit file for a long-running program. Pure (tested). */
export function unitFile(i: { description: string; execStart: string; workingDirectory: string; user: string; environment: string[]; restart: string; after: string }): string {
  const q = (e: string) => (/\s|"/.test(e) ? `"${e.replace(/(["\\])/g, '\\$1')}"` : e);
  return [
    CUSTOM_MARK,
    '[Unit]',
    `Description=${i.description}`,
    `After=${i.after || 'network-online.target'}`,
    `Wants=${i.after || 'network-online.target'}`,
    '',
    '[Service]',
    'Type=simple',
    `ExecStart=${i.execStart}`,
    ...(i.workingDirectory ? [`WorkingDirectory=${i.workingDirectory}`] : []),
    ...(i.user ? [`User=${i.user}`] : []),
    ...i.environment.map((e) => `Environment=${q(e)}`),
    `Restart=${i.restart}`,
    'RestartSec=5',
    '',
    '[Install]',
    'WantedBy=multi-user.target',
    '',
  ].join('\n');
}

/** Custom Service: a systemd unit for a program (Node/Python app, container, script…). */
export async function createService(b: Record<string, unknown>): Promise<{ ok: true; name: string }> {
  if ((await initSystem()) !== 'systemd') throw new AgentError(422, 'UNSUPPORTED', 'Custom services are created as systemd units; this server uses another init system');
  const name = typeof b.name === 'string' ? b.name.replace(/\.service$/, '') : '';
  if (!NAME.test(name)) throw bad('INVALID_INPUT', 'Name: lower-case letters, digits, "-", "_" and "."');
  const path = `/etc/systemd/system/${name}.service`;
  if ((await hostStat(path)) || (await hostCmd(['systemctl', 'cat', `${name}.service`])).code === 0) throw new AgentError(409, 'EXISTS', `A service called ${name} already exists`);
  const execStart = line(b.execStart, 1000, 'Command', true);
  if (!execStart.startsWith('/')) throw bad('INVALID_INPUT', 'The command must start with an absolute path (e.g. /usr/bin/node /srv/app/index.js)');
  const workingDirectory = line(b.workingDirectory, 300, 'Working directory');
  if (workingDirectory && !workingDirectory.startsWith('/')) throw bad('INVALID_INPUT', 'Working directory must be an absolute path');
  const user = line(b.user, 32, 'User');
  if (user && !/^[a-z_][a-z0-9_-]*$/.test(user)) throw bad('INVALID_INPUT', 'Invalid user name');
  // systemd accepts both of these and only fails when the service starts, so they are checked here.
  if (user && (await hostCmd(['getent', 'passwd', user])).code === 2) throw bad('INVALID_INPUT', `There is no user called ${user} on this server`);
  const program = execStart.split(/\s+/)[0]!;
  if (!(await hostStat(program))) throw bad('INVALID_INPUT', `${program} does not exist on this server`);
  if (workingDirectory && !(await hostStat(workingDirectory))) throw bad('INVALID_INPUT', `The folder ${workingDirectory} does not exist on this server`);
  const environment = (Array.isArray(b.environment) ? b.environment : []).map((e) => line(e, 500, 'Environment')).filter(Boolean);
  if (environment.some((e) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(e))) throw bad('INVALID_INPUT', 'Environment lines look like KEY=value');
  const restart = ['always', 'on-failure', 'no'].includes(b.restart as string) ? (b.restart as string) : 'on-failure';
  const after = line(b.after, 200, 'After');
  if (after && !/^[A-Za-z0-9@_.:\- ]+$/.test(after)) throw bad('INVALID_INPUT', 'After: unit names separated by spaces');
  await hostWrite(path, unitFile({ description: line(b.description, 200, 'Description') || name, execStart, workingDirectory, user, environment, restart, after }));
  const verify = await hostCmd(['systemd-analyze', 'verify', path], 30_000);
  if (verify.code !== 0 && /error|invalid|Failed/i.test(verify.err) && !/Cannot add dependency|not found/i.test(verify.err)) {
    await hostCmd(['rm', '-f', path]);
    throw new AgentError(422, 'UNIT_INVALID', `systemd rejected the unit: ${verify.err.trim().split('\n').slice(-2).join(' ')}`);
  }
  await hostCmdOk(['systemctl', 'daemon-reload']);
  if (b.enable === true) await hostCmd(['systemctl', 'enable', `${name}.service`]);
  if (b.start === true) {
    const r = await hostCmd(['systemctl', 'start', `${name}.service`], 60_000);
    if (r.code !== 0) throw new AgentError(422, 'START_FAILED', `Created ${name}, but it did not start: ${(r.err || r.out).trim()}`);
    // Type=simple reports success as soon as the process is forked; a wrong command fails a moment later.
    await new Promise((res) => setTimeout(res, 1500));
    if ((await hostCmd(['systemctl', 'is-failed', '--quiet', `${name}.service`])).code === 0) {
      const why = (await hostCmd(['systemctl', 'show', `${name}.service`, '-p', 'Result', '--value'])).out.trim();
      throw new AgentError(422, 'START_FAILED', `Created ${name}, but it stopped right after starting${why ? ` (${why})` : ''}. Open its logs to see why.`);
    }
  }
  forgetServices();
  return { ok: true, name };
}

/** Delete a service made with Custom Service (stops and disables it first). */
export async function deleteService(name: unknown): Promise<{ ok: true }> {
  const s: HostService = await findService(name);
  const path = `/etc/systemd/system/${s.unit}`;
  if (!s.custom || !((await hostRead(path)) ?? '').startsWith(CUSTOM_MARK)) throw bad('NOT_CUSTOM', 'Only services created here can be deleted here');
  await hostCmd(['systemctl', 'disable', '--now', s.unit], 60_000);
  await hostCmd(['rm', '-rf', path, `${path}.d`]);
  await hostCmd(['systemctl', 'daemon-reload']);
  // A service that had failed would otherwise stay in the failed list as a unit with no file.
  await hostCmd(['systemctl', 'reset-failed', s.unit]);
  forgetServices();
  return { ok: true };
}
