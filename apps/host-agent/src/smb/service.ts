// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbService } from '@servix/types';
import { AgentError, bad } from '../http.js';
import { hostCmd, hostCmdOk } from './cmd.js';
import { packageManager } from '../runtime/package-managers/index.js';
import { confPath } from './conf.js';

/** Package manager on the host, by the first binary present (same table the runtime installer uses). */
async function hostPackageManager(): Promise<string | null> {
  const r = await hostCmd(['sh', '-c', 'for c in apt-get dnf microdnf yum zypper pacman apk xbps-install; do command -v $c >/dev/null 2>&1 && { echo $c; exit 0; }; done; exit 1']);
  const bin = r.out.trim();
  const map: Record<string, string> = { 'apt-get': 'apt', dnf: 'dnf', microdnf: 'microdnf', yum: 'yum', zypper: 'zypper', pacman: 'pacman', apk: 'apk', 'xbps-install': 'xbps' };
  return map[bin] ?? null;
}

/** systemd unit that runs smbd (Debian: smbd, Fedora/Arch: smb); null without systemd. */
async function smbUnit(): Promise<string | null> {
  const sd = await hostCmd(['sh', '-c', 'test -d /run/systemd/system']);
  if (sd.code !== 0) return null;
  for (const u of ['smbd', 'smb']) {
    const r = await hostCmd(['systemctl', 'list-unit-files', `${u}.service`, '--no-legend']);
    if (r.out.trim()) return u;
  }
  return null;
}

async function oldestSmbdPid(): Promise<number | null> {
  const r = await hostCmd(['pgrep', '-o', '-x', 'smbd']);
  const pid = Number(r.out.trim());
  return Number.isFinite(pid) && pid > 0 ? pid : null;
}

export async function serviceStatus(): Promise<SmbService> {
  const v = await hostCmd(['smbd', '-V']);
  const installed = v.code === 0;
  const pid = installed ? await oldestSmbdPid() : null;
  let uptimeSec: number | null = null;
  if (pid) {
    const e = await hostCmd(['ps', '-o', 'etimes=', '-p', String(pid)]);
    uptimeSec = Number(e.out.trim()) || null;
  }
  return {
    installed,
    running: !!pid,
    version: /Version\s+([\d.]+)/.exec(v.out)?.[1] ?? null,
    unit: installed ? await smbUnit() : null,
    uptimeSec,
    packageManager: installed ? null : await hostPackageManager(),
    configPath: installed ? await confPath() : '/etc/samba/smb.conf',
  };
}

export async function requireSamba() {
  const v = await hostCmd(['smbd', '-V']);
  if (v.code !== 0) throw new AgentError(503, 'SMB_NOT_INSTALLED', 'Samba is not installed on this server');
}

/** start | stop | restart smbd (and nmbd for network browsing, when present). */
export async function serviceAction(action: unknown): Promise<SmbService> {
  if (action !== 'start' && action !== 'stop' && action !== 'restart') throw bad('INVALID_ACTION', 'start, stop or restart');
  await requireSamba();
  const unit = await smbUnit();
  if (unit) {
    await hostCmdOk(['systemctl', action, `${unit}.service`], 60_000);
    // Network browsing daemon, if the distro ships it separately.
    const nmb = unit === 'smbd' ? 'nmbd' : 'nmb';
    if ((await hostCmd(['systemctl', 'list-unit-files', `${nmb}.service`, '--no-legend'])).out.trim()) await hostCmd(['systemctl', action, `${nmb}.service`], 60_000);
    if (action !== 'stop') await hostCmd(['systemctl', 'enable', `${unit}.service`]);
  } else {
    // No systemd (containers, Slackware-based systems): run the daemon directly.
    if (action !== 'start') await hostCmd(['pkill', '-x', 'smbd']);
    if (action !== 'stop') {
      await new Promise((r) => setTimeout(r, 500));
      await hostCmdOk(['smbd', '-D']);
    }
  }
  await new Promise((r) => setTimeout(r, 800));
  return serviceStatus();
}

/** Install Samba with the host's package manager, then start it. */
export async function installSamba(): Promise<SmbService> {
  if ((await hostCmd(['smbd', '-V'])).code === 0) return serviceStatus();
  const key = await hostPackageManager();
  const pm = packageManager(key as never);
  if (!pm) throw new AgentError(422, 'SMB_NO_PACKAGE_MANAGER', 'No supported package manager was found on this server — install Samba with your system tools.');
  const script = `${pm.refresh ? `${pm.refresh} && ` : ''}${pm.install(['samba'])}`;
  const r = await hostCmd(['sh', '-c', script], 15 * 60_000);
  if (r.code !== 0 || (await hostCmd(['smbd', '-V'])).code !== 0) {
    throw new AgentError(422, 'SMB_INSTALL_FAILED', `Installing Samba failed: ${(r.err || r.out).trim().split('\n').slice(-3).join(' ')}`);
  }
  // The package's own scripts start (and sometimes restart) smbd: wait for it to settle before reporting.
  for (let i = 0; i < 15; i++) {
    const s = await serviceStatus();
    if (s.running && (s.uptimeSec ?? 0) >= 2) return s;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return serviceAction('start');
}

// ── Throughput: bytes on established port-445 connections (ss TCP counters) ──

let last: { at: number; sent: number; received: number } | null = null;
let rate = { readBps: 0, writeBps: 0 };

let timer: NodeJS.Timeout | null = null;
let lastAsked = 0;

/**
 * Current speed. Asking starts a 5-second sampler that stops itself once
 * nobody has asked for two minutes (the page polls while it is open).
 */
export function throughput(): { readBps: number; writeBps: number } {
  lastAsked = Date.now();
  if (!timer) {
    void sampleThroughput();
    timer = setInterval(() => {
      if (Date.now() - lastAsked > 120_000) {
        clearInterval(timer!);
        timer = null;
        last = null;
        rate = { readBps: 0, writeBps: 0 };
        return;
      }
      void sampleThroughput();
    }, 5000);
    timer.unref();
  }
  return rate;
}

/** Sample the counters; reads = bytes sent to clients, writes = bytes received from them. */
async function sampleThroughput(): Promise<{ readBps: number; writeBps: number }> {
  const r = await hostCmd(['ss', '-tinH', 'state', 'established', '( sport = :445 )']);
  let sent = 0;
  let received = 0;
  for (const m of r.out.matchAll(/bytes_acked:(\d+)/g)) sent += Number(m[1]);
  for (const m of r.out.matchAll(/bytes_received:(\d+)/g)) received += Number(m[1]);
  const now = Date.now();
  if (last && now > last.at) {
    const dt = (now - last.at) / 1000;
    // Counters restart when a connection closes; never report negative speed.
    rate = { readBps: Math.max(0, (sent - last.sent) / dt), writeBps: Math.max(0, (received - last.received) / dt) };
  }
  last = { at: now, sent, received };
  return rate;
}
