// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { hostHasSystemd, hostStat, hostWrite } from '../../host-fs.js';
import { AgentError } from '../../http.js';
import { processRunning, serviceCtl } from '../service-ctl.js';

/** Our own cron entry, for hosts where certbot brought no timer. */
const CRON = '/etc/cron.d/servix-certbot';
/** Alpine's BusyBox cron never reads /etc/cron.d: there the entry is a script run by the daily run-parts. */
const PERIODIC = '/etc/periodic/daily/servix-certbot';
/** The renewal timer certbot installs: Debian/Ubuntu package, snap, Fedora/Arch. */
const TIMERS = ['certbot.timer', 'snap.certbot.renew.timer', 'certbot-renew.timer'];

/** Where certbot is on this host, or null. */
export async function certbotPath(): Promise<string | null> {
  const r = await hostCmd(['sh', '-c', 'command -v certbot || command -v /snap/bin/certbot']);
  return r.code === 0 && r.out.trim() ? r.out.trim().split('\n')[0]! : null;
}

async function timer(): Promise<string | null> {
  if (!(await hostHasSystemd())) return null;
  for (const t of TIMERS) if ((await hostCmd(['systemctl', 'cat', t], 10_000)).code === 0) return t;
  return null;
}

/** What renews Let's Encrypt certificates on this host, and whether it is switched on. */
export async function renewalSchedule(): Promise<{ on: boolean; by: string | null }> {
  const t = await timer();
  if (t) return { on: (await hostCmd(['systemctl', 'is-enabled', t], 10_000)).out.trim() === 'enabled', by: t };
  // Debian's package also ships a cron entry, which only acts on hosts without systemd.
  const file = (await hostStat(PERIODIC)) ? PERIODIC : (await hostStat(CRON)) ? CRON : !(await hostHasSystemd()) && (await hostStat('/etc/cron.d/certbot')) ? '/etc/cron.d/certbot' : null;
  if (!file) return { on: false, by: null };
  // An entry nobody reads renews nothing.
  return (await processRunning('cron', 'crond')) ? { on: true, by: `cron (${file})` } : { on: false, by: `cron (${file}) — the cron daemon is not running` };
}

/** Switch the renewal schedule on or off: certbot's own timer where there is one, else a cron.d entry. */
export async function setRenewalSchedule(on: boolean): Promise<void> {
  const certbot = await certbotPath();
  if (!certbot) throw new AgentError(422, 'CERTBOT_MISSING', "certbot is not installed — automatic Let's Encrypt renewal cannot be enabled");
  const t = await timer();
  if (t) {
    const r = await hostCmd(['systemctl', on ? 'enable' : 'disable', '--now', t], 30_000);
    if (r.code !== 0) throw new AgentError(422, 'TIMER_FAILED', `Could not ${on ? 'enable' : 'disable'} ${t}: ${(r.err || r.out).trim().split('\n').pop() ?? ''}`);
    return;
  }
  if (!on) {
    await hostCmd(['rm', '-f', CRON, PERIODIC]);
    if ((await renewalSchedule()).by) throw new AgentError(422, 'TIMER_FAILED', 'Renewal is scheduled by /etc/cron.d/certbot, which belongs to the certbot package — remove or edit that file to stop it');
    return;
  }
  const periodic = !!(await hostStat('/etc/periodic/daily'));
  if (!periodic && !(await hostStat('/etc/cron.d'))) throw new AgentError(422, 'NO_SCHEDULER', 'This server has neither a certbot timer nor a cron folder (/etc/cron.d, /etc/periodic) — install a cron daemon to renew certificates automatically');
  // The entry needs a cron daemon to read it.
  if (!(await processRunning('cron', 'crond')) && !(await serviceCtl(['cron', 'crond', 'cronie'], 'enable'))) {
    throw new AgentError(422, 'NO_SCHEDULER', 'The cron daemon is not running and could not be started — certificates would not renew');
  }
  // The certbot package's own entry already does the job on a host without systemd.
  if (!(await hostHasSystemd()) && (await hostStat('/etc/cron.d/certbot'))) return;
  if (periodic) await hostWrite(PERIODIC, `#!/bin/sh\n# Managed by Servix (My Server › Settings › Certificates): renew Let's Encrypt certificates once a day.\nexec ${certbot} renew --quiet\n`, '755');
  else await hostWrite(CRON, `# Managed by Servix (My Server › Settings › Certificates): renew Let's Encrypt certificates twice a day.\n17 3,15 * * * root ${certbot} renew --quiet\n`);
}
