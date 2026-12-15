// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostService } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostStat } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { initSystem } from './init.js';
import { findService, forgetServices } from './list.js';

type Action = 'start' | 'stop' | 'restart' | 'reload';
type Startup = 'enabled' | 'disabled' | 'masked';

function guard(s: HostService, what: string) {
  if (s.protected) throw new AgentError(422, 'PROTECTED', `${s.name} keeps the server or Servix running; ${what} it here would cut this page off. Use a terminal if you really need to.`);
}

async function run(args: string[], what: string) {
  const r = await hostCmd(args, 120_000);
  if (r.code !== 0) {
    const text = (r.err || r.out).trim();
    // systemd's own wording for these two is hard to act on.
    if (/Job type reload is not applicable/i.test(text)) throw new AgentError(422, 'SERVICE_FAILED', `${what.replace(/^reload /, '')} has no reload command — restart it to apply changes.`);
    if (/Failed to mask unit: File .* already exists/i.test(text)) throw new AgentError(422, 'SERVICE_FAILED', `${what.replace(/^mask /, '')} is defined in /etc/systemd/system, and systemd cannot mask a unit that lives there. Disable it instead.`);
    throw new AgentError(422, 'SERVICE_FAILED', `${what} failed: ${text.split('\n').slice(-3).join(' ') || `exit ${r.code}`}`);
  }
  return r.out;
}

/** start | stop | restart | reload a service. */
export async function serviceAction(b: Record<string, unknown>): Promise<{ ok: true }> {
  const s = await findService(b.name);
  const a = b.action as Action;
  if (!['start', 'stop', 'restart', 'reload'].includes(a)) throw bad('INVALID_INPUT', 'Action: start, stop, restart or reload');
  if (a === 'stop' || a === 'restart') guard(s, a === 'stop' ? 'stopping' : 'restarting');
  const init = await initSystem();
  if (init === 'systemd') await run(['systemctl', a, s.unit], `${a} ${s.name}`);
  else if (init === 'openrc') await run(['rc-service', s.name, a], `${a} ${s.name}`);
  else await run([s.unit, a], `${a} ${s.name}`);
  forgetServices();
  return { ok: true };
}

/** Start at boot or not (systemd can also mask: never start, even as a dependency). */
export async function setStartup(b: Record<string, unknown>): Promise<{ ok: true }> {
  const s = await findService(b.name);
  const mode = b.mode as Startup;
  if (!['enabled', 'disabled', 'masked'].includes(mode)) throw bad('INVALID_INPUT', 'Startup: enabled, disabled or masked');
  if (mode !== 'enabled') guard(s, mode === 'masked' ? 'masking' : 'disabling');
  const init = await initSystem();
  if (init === 'systemd') {
    if (mode === 'masked') await run(['systemctl', 'mask', s.unit], `mask ${s.name}`);
    else {
      if (s.startup === 'masked') await run(['systemctl', 'unmask', s.unit], `unmask ${s.name}`);
      await run(['systemctl', mode === 'enabled' ? 'enable' : 'disable', s.unit], `${mode === 'enabled' ? 'enable' : 'disable'} ${s.name}`);
    }
  } else if (init === 'openrc') {
    if (mode === 'masked') throw bad('UNSUPPORTED', 'Masking is a systemd feature');
    await run(['rc-update', mode === 'enabled' ? 'add' : 'del', s.name, 'default'], `${mode} ${s.name}`);
  } else if (init === 'slackware') {
    if (mode === 'masked') throw bad('UNSUPPORTED', 'Masking is a systemd feature');
    await run(['chmod', mode === 'enabled' ? '+x' : '-x', s.unit], `${mode} ${s.name}`);
  } else {
    if (mode === 'masked') throw bad('UNSUPPORTED', 'Masking is a systemd feature');
    if (await hostStat('/usr/sbin/update-rc.d')) {
      // "defaults" creates missing links; "enable" turns K links left by an earlier disable back into S links.
      if (mode === 'enabled') await run(['update-rc.d', s.name, 'defaults'], `enable ${s.name}`);
      await run(['update-rc.d', s.name, mode === 'enabled' ? 'enable' : 'disable'], `${mode} ${s.name}`);
    } else await run(['chkconfig', s.name, mode === 'enabled' ? 'on' : 'off'], `${mode} ${s.name}`);
  }
  forgetServices();
  return { ok: true };
}

/** Read-only and state-changing subcommands the Service Commands box accepts (one service, no extra arguments). */
const COMMANDS = ['status', 'start', 'stop', 'restart', 'reload', 'try-restart', 'reload-or-restart', 'enable', 'disable', 'is-active', 'is-enabled', 'is-failed', 'show', 'cat', 'list-dependencies', 'mask', 'unmask', 'reset-failed', 'kill', 'help'];

/** `systemctl <command> <service>` (or the init script's command) and its output. */
export async function serviceCommand(b: Record<string, unknown>): Promise<{ code: number | null; output: string }> {
  const s = await findService(b.name);
  const words = typeof b.command === 'string' ? b.command.trim().split(/\s+/).filter(Boolean) : [];
  const cmd = words[0] === 'systemctl' ? words[1] : words[0];
  const target = words[words[0] === 'systemctl' ? 2 : 1];
  if (!cmd || !COMMANDS.includes(cmd) || words.length > (words[0] === 'systemctl' ? 3 : 2)) throw bad('INVALID_INPUT', `One of: ${COMMANDS.join(', ')} (for this service only)`);
  if (target && target !== s.name && target !== s.unit && target !== `${s.name}.service`) throw bad('INVALID_INPUT', `This box runs commands for ${s.name} only; select the other service first`);
  if (['stop', 'disable', 'mask', 'kill', 'restart', 'try-restart', 'reload-or-restart'].includes(cmd)) guard(s, cmd);
  const init = await initSystem();
  const argv = init === 'systemd' ? ['systemctl', '--no-pager', cmd, s.unit] : init === 'openrc' ? ['rc-service', s.name, cmd] : [s.unit, cmd];
  const r = await hostCmd(argv, 60_000);
  forgetServices();
  return { code: r.code, output: `$ ${argv.join(' ')}\n${`${r.out}${r.err}`.trim()}`.slice(0, 200_000) };
}

/** systemctl daemon-reload (after editing unit files). */
export async function daemonReload(): Promise<{ ok: true }> {
  if ((await initSystem()) !== 'systemd') return { ok: true };
  await run(['systemctl', 'daemon-reload'], 'daemon-reload');
  forgetServices();
  return { ok: true };
}
