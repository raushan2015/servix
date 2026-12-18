// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createConnection } from 'node:net';
import { once } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { resourcePolicySchema } from '@servix/validation';
import { BackgroundLimits, targets } from '../src/resources/limits.js';
import { defaults, Pressure } from '../src/resources/pressure.js';
import { ResourceManager } from '../src/resources/manager.js';
import { bridgeAddress, candidate, WakeGateway } from '../src/resources/wake.js';
import { ContainerStats } from '../src/docker/stats.js';
import type { Sampler } from '../src/sampler.js';
import * as fs from '../src/fs-util.js';
import * as docker from '../src/docker/engine.js';

const tempDirs: string[] = [];
async function temp() {
  const dir = await mkdtemp(join(tmpdir(), 'servix-policy-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(tempDirs.splice(0).map(p => rm(p, { recursive: true, force: true })));
});

const calm = { cpuPct: 15, availableMiB: 4096, memoryPressure: 0, ioPressure: 1, sampledAt: new Date().toISOString() };
it('filters spikes, protects RAM immediately and requires sustained headroom to restore', () => {
  const monitor = new Pressure();
  monitor.observe({ ...calm, cpuPct: 95 }, defaults);
  expect(monitor.constrained).toBe(false);
  monitor.observe({ ...calm, ioPressure: 30 }, defaults);
  expect(monitor.state).toBe('busy');
  monitor.observe(null, defaults);
  expect(monitor.constrained).toBe(true);
  for (let i = 0; i < 3; i++) monitor.observe(calm, defaults);
  expect(monitor.state).toBe('recovering');
  monitor.observe(calm, defaults, 2000000);
  expect(monitor.state).toBe('normal');
  expect(monitor.quiet).toBe(false);
  for (let i = 0; i < 4; i++) monitor.observe(calm, defaults);
  expect(monitor.quiet).toBe(true);
  monitor.observe({ ...calm, availableMiB: 100 }, defaults);
  expect(monitor.state).toBe('critical');
  expect(monitor.quiet).toBe(false);
});

it('rejects untrusted scopes and preserves limits already below the requested caps', () => {
  for (const unit of ['servix-agent.service', 'postgresql.service', 'actions.runner.x/../abc.service', '../docker.service']) {
    expect(resourcePolicySchema.safeParse({ ...defaults, units: [unit] }).success).toBe(false);
  }
  const tight = { 'cpu.max': '50000 100000', 'memory.high': '104857600' };
  expect(targets(tight, defaults)).toEqual(tight);
});

it('recovers the pre-pressure limits after restart without overwriting an external edit or a new service', async () => {
  const root = await temp();
  const journal = join(root, 'limits');
  const name = 'servix-batch-tests.service';
  const unit = join(root, name);
  const cpu = join(unit, 'cpu.max');
  const ram = join(unit, 'memory.high');
  await mkdir(unit);
  await writeFile(cpu, 'max 50000');
  await writeFile(ram, 'max');
  await new BackgroundLimits(journal, root).reconcile(name, defaults);
  expect(await readFile(cpu, 'utf8')).toBe('50000 50000');
  expect(await readFile(ram, 'utf8')).toBe('2147483648');
  const restarted = new BackgroundLimits(journal, root);
  await restarted.load();
  await writeFile(cpu, '20000 50000');
  await restarted.reconcile(name, null);
  expect(await readFile(cpu, 'utf8')).toBe('20000 50000');
  expect(await readFile(ram, 'utf8')).toBe('max');
  await restarted.reconcile(name, defaults);
  await rename(unit, unit + '.previous');
  await mkdir(unit);
  await writeFile(ram, '123');
  await restarted.reconcile(name, null);
  expect(await readFile(ram, 'utf8')).toBe('123');
});

it('starts in monitor mode and rejects stale policy writes', async () => {
  const dir = await temp();
  const rm = new ResourceManager(dir, { cpu: { pct: 32 }, rxRate: 0, txRate: 0 } as Sampler, new ContainerStats());
  await rm.start();
  try {
    expect(rm.defer('task')).toBe(false);
    const save = rm.routes()['POST /v1/resource-manager']!;
    const body = { ...defaults, enabled: true, deferTagged: true };
    const ctx = { body } as Parameters<typeof save>[0];
    expect(await save(ctx)).toEqual({ ...body, revision: 1 });
    expect(rm.defer('task')).toBe(true);
    await expect(save(ctx)).rejects.toMatchObject({ status: 409 });
  } finally { await rm.stop(); }
});

const id = 'b'.repeat(64);
function appInfo() {
  return {
    Id: id, Name: '/sandbox', State: { StartedAt: 'first-run', Status: 'running' },
    Config: { Labels: { 'servix.wake': '22335:8080' } },
    HostConfig: { Privileged: false, AutoRemove: false, NetworkMode: 'bridge', PortBindings: {} },
    NetworkSettings: { Networks: { bridge: { IPAddress: '172.17.0.9', NetworkID: 'a'.repeat(64) } } },
  };
}

const network = {
  Driver: 'bridge', Options: { 'com.docker.network.bridge.name': 'docker0' },
  Containers: { [id]: { IPv4Address: '172.17.0.9/16' } },
};
const route = JSON.stringify([{ dev: 'docker0', prefsrc: '172.17.0.1' }]);

it('refuses to forward traffic when the Docker address routes through a VPN', async () => {
  vi.spyOn(docker, 'engineJson').mockResolvedValue(network);
  vi.spyOn(fs, 'run').mockResolvedValue(JSON.stringify([{ dev: 'tailscale0', prefsrc: '100.64.0.1' }]));
  await expect(bridgeAddress(appInfo())).rejects.toThrow('Unsafe container route');
});

it('requires opt-in, an isolated network and no published ports', () => {
  const i = appInfo();
  expect(candidate(i)?.port).toBe(22335);
  for (const change of [{ Privileged: true }, { AutoRemove: true }, { PortBindings: { '80/tcp': [] } }, { NetworkMode: 'host' }]) {
    expect(candidate({ ...i, HostConfig: { ...i.HostConfig, ...change } })).toBeNull();
  }
  i.Config.Labels['servix.wake'] = '22:8080';
  expect(candidate(i)).toBeNull();
});

it('sleeps only after continuous idle samples and restores the same sleeping instance when disabled', async () => {
  const dir = await temp();
  const info = appInfo();
  info.Config.Labels['servix.wake'] = (20000 + Math.floor(Math.random() * 10000)) + ':8080';
  vi.spyOn(fs, 'run').mockResolvedValue(route);
  const api = vi.spyOn(docker, 'engineJson').mockImplementation(async (method, path) => {
    if (path.startsWith('/networks/')) return network;
    if (method === 'POST') info.State.Status = path.endsWith('/start') ? 'running' : 'exited';
    return info;
  });
  const clock = vi.spyOn(Date, 'now');
  const now = Date.now();
  const events: string[] = [];
  const app = candidate(info)!;
  const g = new WakeGateway(app, dir, e => events.push(e));
  const stats = new ContainerStats();
  await g.open();
  try {
    clock.mockReturnValue(now + 360000);
    await g.tick(5, stats);
    expect(api.mock.calls.every(([m]) => m === 'GET')).toBe(true);
    const s = { t: Date.now(), activeAt: Date.now(), cpu: 0, mem: 0, memLimit: 0 };
    stats.history.set(id, [s]);
    await g.tick(5, stats);
    expect(events).toEqual([]);
    clock.mockReturnValue(now + 680000);
    s.t = Date.now();
    await g.tick(5, stats);
    expect(g.sleeping).toBe(true);
  } finally { await g.close(true); }
  expect(events).toEqual(['sleep', 'wake']);
});

it('does not wake a manually stopped container on an incoming connection', async () => {
  const info = appInfo();
  info.Config.Labels['servix.wake'] = (20000 + Math.floor(Math.random() * 10000)) + ':8080';
  vi.spyOn(fs, 'run').mockResolvedValue(route);
  const api = vi.spyOn(docker, 'engineJson').mockImplementation(async (_, path) => path.startsWith('/networks/') ? network : info);
  const app = candidate(info)!;
  const port = app.port;
  const g = new WakeGateway(app, await temp(), () => {});
  await g.open();
  info.State.Status = 'exited';
  try {
    const socket = createConnection(port, '127.0.0.1');
    await once(socket, 'close');
    expect(api.mock.calls.every(([method]) => method === 'GET')).toBe(true);
  } finally { await g.close(true); }
});

it('remembers network activity between checks and resets idle time after a telemetry gap', async () => {
  let network = 0;
  let system = 100;
  const now = vi.spyOn(Date, 'now');
  vi.spyOn(docker, 'engineJson').mockImplementation(async (_, path) => {
    if (path === '/containers/json') return [{ Id: id }];
    return {
      cpu_stats: { cpu_usage: { total_usage: 0 }, system_cpu_usage: ++system },
      memory_stats: {}, networks: { eth0: { rx_bytes: network, tx_bytes: 0 } },
    };
  });
  const stats = new ContainerStats();
  const tick = async (at: number) => {
    now.mockReturnValue(at);
    await stats.sample();
    return stats.latest(id)?.activeAt;
  };
  expect(await tick(10000)).toBe(10000);
  expect(await tick(20000)).toBe(10000);
  network = 500;
  expect(await tick(30000)).toBe(30000);
  expect(await tick(40000)).toBe(30000);
  expect(await tick(75000)).toBe(75000);
});
