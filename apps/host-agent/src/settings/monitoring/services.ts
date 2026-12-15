// Author: RAUSHAN KUMAR CHAUDHARY
import { connect } from 'node:net';
import { hostCmd } from '../../host-cmd.js';
import type { MonitoredService } from '@servix/types';
import { hostHasSystemd } from '../../host-fs.js';
import { recentServices } from '../services/list.js';

export interface ServiceProbe {
  unit: string;
  active: boolean;
  status: MonitoredService['status'];
  uptime: string;
  /** Milliseconds of a real TCP connect to the service's port, when it listens. */
  responseMs: number | null;
}

/** Units that exist AND are enabled/running on this host — the default monitored set. */
export async function defaultMonitoredUnits(): Promise<string[]> {
  const candidates = ['ssh', 'sshd', 'docker', 'cron', 'crond', 'systemd-journald', 'nginx', 'postgresql', 'redis-server', 'tailscaled', 'smbd', 'smartd', 'containerd', 'libvirtd'];
  // Whatever the init system is (systemd, OpenRC, SysV, rc scripts), the services list knows what exists.
  const all = await recentServices().catch(() => []);
  const found = candidates.filter((c) => all.some((s) => s.name === c && (s.state === 'running' || s.startup !== 'disabled')));
  // ssh/sshd and cron/crond are two names for one daemon: keep the one that actually runs here.
  const running = (n: string) => all.some((s) => s.name === n && s.state === 'running');
  const twin: Record<string, string> = { ssh: 'sshd', sshd: 'ssh', cron: 'crond', crond: 'cron' };
  return found.filter((u) => !twin[u] || !found.includes(twin[u]!) || running(u) || (!running(twin[u]!) && u < twin[u]!));
}

/** Listening ports (from ss on the host), mapped to the unit that owns them. */
export async function listeningPorts(): Promise<Map<string, { port: number; host: string }>> {
  const r = await hostCmd(['ss', '-tlnp'], 10_000);
  const map = new Map<string, { port: number; host: string }>();
  if (r.code !== 0) return map;
  for (const line of r.out.split('\n')) {
    const m = /LISTEN\s+\S+\s+\S+\s+(\[[^\]]+\]|[^:\s]+):(\d+)\s+.*users:\(\("([^"]+)"/.exec(line);
    if (!m) continue;
    const unit = m[3]!.replace(/.service$/, '').replace(/@.*$/, '');
    const host = m[1]!.startsWith('[') ? m[1]!.slice(1, -1) : m[1]!;
    map.set(unit, { host: host === '*' || host === '0.0.0.0' ? '127.0.0.1' : host, port: Number(m[2]) || 0 });
  }
  return map;
}

/** Measure a real TCP connect to a listening port on this host. */
function probeTcp(host_: string, port: number): Promise<number | null> {
  return new Promise((resolve) => {
    const at = performance.now();
    const s = connect({ host: host_, port }, () => {
      resolve(Math.round((performance.now() - at) * 10) / 10);
      s.destroy();
    });
    s.setTimeout(2_000, () => {
      s.destroy();
      resolve(null);
    });
    s.on('error', () => resolve(null));
  });
}

const sinceLabel = (iso: string | null): string => {
  if (!iso) return '—';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  const d = Math.floor(s / 86400);
  if (d >= 1) return `${d} day${d === 1 ? '' : 's'}`;
  const h = Math.floor(s / 3600);
  if (h >= 1) return `${h} hour${h === 1 ? '' : 's'}`;
  const m = Math.max(1, Math.floor(s / 60));
  return `${m} min`;
};

/** Real state of the monitored services: the init system says what runs; a TCP connect times the response. */
export async function probeServices(units: string[]): Promise<MonitoredService[]> {
  const [ports, all] = await Promise.all([listeningPorts(), recentServices().catch(() => [])]);
  // Start times in one call where systemd records them; other init systems do not keep one.
  const since = new Map<string, string>();
  if (units.length && (await hostHasSystemd())) {
    const r = await hostCmd(['systemctl', 'show', ...units.map((u) => `${u}.service`), '-p', 'Id', '-p', 'ActiveEnterTimestamp', '--timestamp=unix'], 10_000);
    for (const block of r.out.split('\n\n')) {
      const id = /^Id=(.+)\.service$/m.exec(block)?.[1];
      // "--timestamp=unix" prints "@1759630000" (seconds).
      const at = Number(/^ActiveEnterTimestamp=@(\d+)/m.exec(block)?.[1]);
      if (id && at > 0) since.set(id, new Date(at * 1000).toISOString());
    }
  }
  return Promise.all(
    units.map(async (unit): Promise<MonitoredService> => {
      const svc = all.find((s) => s.name === unit);
      const isActive = svc?.state === 'running';
      const entered = since.get(unit) ?? null;
      let responseMs: number | null = null;
      const p = ports.get(unit);
      if (isActive && p) responseMs = await probeTcp(p.host, p.port);
      return {
        id: unit,
        name: unit,
        status: isActive ? 'Running' : svc?.state === 'failed' ? 'Error' : 'Stopped',
        responseTime: responseMs != null ? `${responseMs} ms` : '—',
        uptime: isActive ? sinceLabel(entered) : '—',
        lastChecked: new Date().toISOString(),
      };
    }),
  );
}
