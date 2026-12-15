// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostService, HostServiceDetail, ServiceHealth, ServicesOverview } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { bad, notFound } from '../../http.js';
import { initSystem } from './init.js';
import { scriptDetail, scriptServices } from './scripts.js';
import { systemdDetail, systemdServices } from './systemd.js';

export const NAME = /^[A-Za-z0-9@_.:-]{1,128}$/;

/** Services worth watching, in the order shown, with the names distros use. */
const HEALTH: [string, string[]][] = [
  ['SSH', ['ssh', 'sshd', 'openssh']],
  ['Docker', ['docker']],
  ['libvirtd', ['libvirtd', 'libvirt']],
  ['Samba', ['smbd', 'smb', 'samba']],
  ['Firewall', ['ufw', 'firewalld', 'nftables', 'iptables']],
  ['Fail2ban', ['fail2ban']],
  ['Cron', ['cron', 'crond', 'cronie', 'crond.service']],
  ['NTP', ['chrony', 'chronyd', 'systemd-timesyncd', 'ntp', 'ntpd']],
  ['Syslog', ['rsyslog', 'syslog-ng', 'syslogd', 'systemd-journald']],
];

const RUNTIMES = ['node', 'python3', 'docker', 'podman', 'java', 'php', 'bash'];

/** Where each runtime lives on this host ("node" → "/usr/local/bin/node"). */
async function runtimes(): Promise<Record<string, string>> {
  const r = await hostCmd(['sh', '-c', 'for b in "$@"; do p=$(command -v "$b" 2>/dev/null) && case "$p" in /*) echo "$b=$p";; esac; done; true', 'sh', ...RUNTIMES]);
  return Object.fromEntries(r.out.split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
}

let recent: { at: number; value: Promise<HostService[]> } | null = null;
let listing: Promise<HostService[]> | null = null;

export function forgetServices(): void {
  recent = null;
  listing = null;
}

/**
 * The services list, at most 20 s old. Listing every unit is slow on a busy
 * host; dashboards that only count or look up services share one listing.
 */
export function recentServices(): Promise<HostService[]> {
  if (!recent || Date.now() - recent.at > 20_000) return listServices();
  return recent.value;
}

export async function listServices(): Promise<HostService[]> {
  if (listing) return listing;
  const run = (async () => {
    const init = await initSystem();
    if (init === 'systemd') return systemdServices();
    if (init) return scriptServices(init);
    return [];
  })();
  listing = run;
  recent = { at: Date.now(), value: run };
  run.catch(() => {
    if (recent?.value === run) recent = null;
  }).finally(() => {
    if (listing === run) listing = null;
  });
  return run;
}

export async function servicesOverview(): Promise<ServicesOverview> {
  const init = await initSystem();
  const services = await listServices();
  const health: ServiceHealth[] = [];
  for (const [label, names] of HEALTH) {
    const s = names.map((n) => services.find((x) => x.name === n)).find((x) => x && (x.startup !== 'disabled' || x.state === 'running'));
    if (s) health.push({ name: s.name, label, state: s.state });
  }
  const sys = init === 'systemd' ? (await hostCmd(['systemctl', 'is-system-running'])).out.trim() || null : null;
  return { init, services, systemState: sys, health, runtimes: await runtimes() };
}

export async function findService(name: unknown): Promise<HostService> {
  if (typeof name !== 'string' || !NAME.test(name)) throw bad('INVALID_INPUT', 'Invalid service name');
  const s = (await listServices()).find((x) => x.name === name || x.unit === name);
  if (!s) throw notFound(`Service ${name}`);
  return s;
}

export async function serviceDetail(name: unknown): Promise<HostServiceDetail> {
  const s = await findService(name);
  return (await initSystem()) === 'systemd' ? systemdDetail(s.unit, s) : scriptDetail(s);
}
