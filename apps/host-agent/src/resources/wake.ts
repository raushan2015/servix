// Author: RAUSHAN KUMAR CHAUDHARY
import { createConnection, createServer, isIPv4, type Socket } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { run } from '../fs-util.js';
import { engineJson } from '../docker/engine.js';
import type { ContainerStats } from '../docker/stats.js';
import { persist } from './store.js';

export interface WakeApp { id: string; name: string; port: number; target: number }
interface Inspect {
  Id: string; Name: string;
  State: { Status: string; StartedAt: string };
  Config: { Labels: Record<string, string> | null };
  HostConfig: { Privileged: boolean; AutoRemove: boolean; NetworkMode: string; PublishAllPorts?: boolean; PortBindings: Record<string, unknown> | null };
  NetworkSettings: { Networks: Record<string, { IPAddress: string; NetworkID: string }> };
}

// Only a deliberately labelled, private, single-network development container.
// No host port forwarding, caller-provided destinations, DNS or public listeners.
export function candidate(i: Inspect): WakeApp | null {
  const match = /^(2\d{4}):(\d{1,5})$/.exec(i.Config.Labels?.['servix.wake'] ?? '');
  const h = i.HostConfig;
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 65535 || !/^[a-f0-9]{64}$/.test(i.Id) ||
      h.AutoRemove || h.Privileged || h.PublishAllPorts || Object.keys(h.PortBindings ?? {}).length ||
      /^(host|none|container:)/.test(h.NetworkMode) || Object.keys(i.NetworkSettings.Networks).length !== 1) return null;
  return { id: i.Id, name: i.Name.replace(/^\//, ''), port: Number(match[1]), target: Number(match[2]) };
}

async function inspect(id: string) {
  return engineJson<Inspect>('GET', '/containers/' + id + '/json', undefined, 3000);
}

// RFC1918 destinations can overlap a VPN. Check the kernel route and Docker
// network membership before stopping an app or sending it any client data.
export async function bridgeAddress(i: Inspect) {
  const endpoint = Object.values(i.NetworkSettings.Networks)[0];
  const ip = endpoint?.IPAddress ?? '';
  const id = endpoint?.NetworkID ?? '';
  if (!/^[a-f0-9]{64}$/.test(id) || !isIPv4(ip) || !/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip)) {
    throw Error('Private bridge required');
  }
  const network = await engineJson<{
    Driver: string; Options: Record<string, string> | null; Containers: Record<string, { IPv4Address: string }>;
  }>('GET', '/networks/' + id, undefined, 3000);
  const bridge = network.Options?.['com.docker.network.bridge.name'] || 'br-' + id.slice(0, 12);
  const route = JSON.parse(await run('ip', ['-j', 'route', 'get', ip], 1500) ?? '[]')[0];
  if (network.Driver !== 'bridge' || network.Containers?.[i.Id]?.IPv4Address?.split('/')[0] !== ip ||
      route?.dev !== bridge || route.gateway || !isIPv4(route.prefsrc ?? '')) throw Error('Unsafe container route');
  return { host: ip, localAddress: String(route.prefsrc) };
}

export async function discoverApps() {
  const filter = encodeURIComponent(JSON.stringify({ label: ['servix.wake'] }));
  const rows = await engineJson<{Id: string}[]>('GET', '/containers/json?all=1&filters=' + filter, undefined, 3000);
  const result = await Promise.all(rows.slice(0, 64).map(async r => candidate(await inspect(r.Id))));
  return result.filter((a): a is WakeApp => !!a);
}

export class WakeGateway {
  private readonly server = createServer({ pauseOnConnect: true }, s => this.accept(s));
  private active = 0;
  private idleSince = Date.now();
  private transition: Promise<void> = Promise.resolve();
  private startedAt: string | null = null;
  private closing = false;
  private readonly marker: string;
  get sleeping() { return this.startedAt !== null; }
  get listening() { return this.server.listening; }
  failed = false;

  constructor(readonly app: WakeApp, dir: string, private readonly event: (kind: 'sleep' | 'wake') => void) {
    this.marker = join(dir, app.id + '.sleep');
    this.server.maxConnections = 64;
    this.server.on('error', () => { this.failed = true; });
  }

  async open() {
    this.startedAt = await readFile(this.marker, 'utf8').then(s => JSON.parse(s) as string).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return null;
      throw e;
    });
    const current = await this.checked();
    if (current.State.Status === 'running') await bridgeAddress(current);
    else if (!this.sleeping) throw Error('Start the app before enabling sleep');
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.app.port, '127.0.0.1', () => {
        this.server.off('error', reject);
        resolve();
      });
    });
  }

  private async checked() {
    const i = await inspect(this.app.id);
    const a = candidate(i);
    if (!a || a.id !== this.app.id || a.target !== this.app.target || a.port !== this.app.port) throw Error('Container configuration changed');
    return i;
  }

  private serial<T>(fn: () => Promise<T>) {
    const next = this.transition.then(fn);
    this.transition = next.then(() => {}, () => { this.failed = true; });
    return next;
  }

  async tick(minutes: number, stats: ContainerStats) {
    const s = stats.latest(this.app.id);
    if (this.sleeping || !this.listening || this.active || !s || Date.now() - s.t > 30000 || s.cpu >= 1 || !s.activeAt) {
      this.idleSince = Date.now();
      return;
    }
    this.idleSince = Math.max(this.idleSince, s.activeAt);
    if (Date.now() - this.idleSince < minutes * 60000) return;
    await this.serial(async () => {
      const i = await this.checked();
      if (this.closing || this.active || i.State.Status !== 'running' || Date.now() - this.idleSince < minutes * 60000) return;
      await bridgeAddress(i);
      await persist(this.marker, i.State.StartedAt);
      this.startedAt = i.State.StartedAt;
      if (this.active || this.closing) return this.clearMarker();
      try {
        await engineJson('POST', '/containers/' + this.app.id + '/stop?t=15', undefined, 20000);
      } catch (e) {
        if ((await this.checked()).State.Status === 'running') await this.clearMarker();
        throw e;
      }
      this.failed = false;
      this.event('sleep');
    });
  }

  private async clearMarker() {
    await unlink(this.marker);
    this.startedAt = null;
    this.idleSince = Date.now();
  }

  private async wake() {
    let i = await this.checked();
    if (this.sleeping) {
      if (i.State.Status === 'exited' && i.State.StartedAt === this.startedAt) {
        await engineJson('POST', '/containers/' + this.app.id + '/start', undefined, 15000);
        i = await this.checked();
        if (i.State.Status !== 'running') throw Error('Container did not start');
        this.event('wake');
      }
      await this.clearMarker();
    }
    if (i.State.Status !== 'running') throw Error('App was manually stopped');
    return i;
  }

  private accept(socket: Socket) {
    if (this.closing) return socket.destroy();
    this.active++;
    let upstream: Socket | undefined;
    socket.on('error', () => socket.destroy());
    socket.once('close', () => {
      upstream?.destroy();
      this.active--;
      this.idleSince = Date.now();
    });
    const connect = async () => {
      const address = await bridgeAddress(await this.serial(() => this.wake()));
      const until = Date.now() + 20000;
      while (!socket.destroyed && Date.now() < until) {
        const target = createConnection({ ...address, port: this.app.target });
        upstream = target;
        const ok = await new Promise<boolean>(resolve => {
          target.setTimeout(1500, () => target.destroy());
          target.once('connect', () => resolve(true));
          target.once('close', () => resolve(false));
          target.on('error', () => target.destroy());
        });
        if (ok) {
          // A restarted container may have surrendered this address while the port was warming up.
          const current = await this.checked();
          if (current.State.Status !== 'running' || Object.values(current.NetworkSettings.Networks)[0]?.IPAddress !== address.host || target.destroyed) {
            target.destroy();
            throw Error('Bridge address changed');
          }
          this.failed = false;
          target.setTimeout(0);
          target.once('close', () => socket.destroy());
          socket.pipe(target).pipe(socket);
          return;
        }
        await delay(350);
      }
      socket.destroy();
      this.failed = true;
    };
    void connect().catch(() => { this.failed = true; socket.destroy(); });
  }

  async close(restore: boolean) {
    this.closing = true;
    if (this.listening) this.server.close();
    await this.serial(async () => { if (restore && this.sleeping) await this.wake(); });
  }
}
