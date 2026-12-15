// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile, statfs } from 'node:fs/promises';
import { cpus, freemem, totalmem } from 'node:os';
import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { SystemResources } from '@servix/types';
import { Redis } from 'ioredis';
import { REDIS } from '../../../core/redis/redis.module.js';

const HOUR_KEY = (d: Date) => `metrics:host:${d.toISOString().slice(0, 13)}`;

const GB = 1024 ** 3;
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Host CPU, memory, disk and network as seen from the API container, sampled
 * every 5 s (CPU and network are rates, so they need two readings).
 */
@Injectable()
export class ResourceSampler implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private prevCpu = cpuTimes();
  private prevNet: { rx: number; tx: number; at: number } | null = null;
  private latest: Pick<SystemResources, 'cpu' | 'network'> = { cpu: { pct: 0, cores: cpus().length }, network: { pct: 0, upMbps: 0, downMbps: 0 } };

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onModuleInit() {
    void this.sample();
    this.timer = setInterval(() => void this.sample(), 5_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async sample() {
    const cpu = cpuTimes();
    const idle = cpu.idle - this.prevCpu.idle;
    const total = cpu.total - this.prevCpu.total;
    this.prevCpu = cpu;
    const net = await netBytes().catch(() => null);
    let network = this.latest.network;
    if (net && this.prevNet) {
      const secs = (net.at - this.prevNet.at) / 1000;
      const downMbps = ((net.rx - this.prevNet.rx) * 8) / 1e6 / secs;
      const upMbps = ((net.tx - this.prevNet.tx) * 8) / 1e6 / secs;
      // Utilisation against a 1 Gbps link.
      network = { pct: Math.min(100, Math.round(((downMbps + upMbps) / 1000) * 100)), upMbps: round1(upMbps), downMbps: round1(downMbps) };
    }
    this.prevNet = net;
    this.latest = { cpu: { pct: total > 0 ? Math.round((1 - idle / total) * 100) : 0, cores: cpus().length }, network };
    // Hourly sums for the "Last 24 Hours" view (Analytics › System Resource Usage).
    const mem = await memory();
    const key = HOUR_KEY(new Date());
    await this.redis
      .multi()
      .hincrbyfloat(key, 'cpu', this.latest.cpu.pct)
      .hincrbyfloat(key, 'mem', (mem.used / mem.total) * 100)
      .hincrbyfloat(key, 'up', network.upMbps)
      .hincrbyfloat(key, 'down', network.downMbps)
      .hincrby(key, 'n', 1)
      .expire(key, 60 * 60 * 26)
      .exec()
      .catch(() => undefined);
  }

  async read(window: 'now' | '24h' = 'now'): Promise<SystemResources> {
    const mem = await memory();
    const fs = await statfs('/');
    const diskTotal = fs.blocks * fs.bsize;
    const diskUsed = diskTotal - fs.bavail * fs.bsize;
    const avg = window === '24h' ? await this.average24h() : null;
    const memPct = avg?.mem ?? (mem.used / mem.total) * 100;
    return {
      cpu: { pct: avg ? Math.round(avg.cpu) : this.latest.cpu.pct, cores: this.latest.cpu.cores },
      network: avg ? { pct: Math.min(100, Math.round(((avg.up + avg.down) / 1000) * 100)), upMbps: round1(avg.up), downMbps: round1(avg.down) } : this.latest.network,
      memory: { pct: Math.round(memPct), usedGb: round1((memPct / 100) * (mem.total / GB)), totalGb: round1(mem.total / GB) },
      disk: { pct: Math.round((diskUsed / diskTotal) * 100), usedGb: Math.round(diskUsed / GB), totalGb: Math.round(diskTotal / GB) },
      sampledAt: new Date().toISOString(),
      window,
    };
  }

  /** Averages over the last 24 hourly buckets that have samples. */
  private async average24h(): Promise<{ cpu: number; mem: number; up: number; down: number } | null> {
    const pipe = this.redis.pipeline();
    for (let i = 0; i < 24; i++) pipe.hgetall(HOUR_KEY(new Date(Date.now() - i * 3_600_000)));
    const rows = ((await pipe.exec()) ?? []).map(([, v]) => (v ?? {}) as Record<string, string>).filter((r) => Number(r.n) > 0);
    const n = rows.reduce((a, r) => a + Number(r.n), 0);
    if (!n) return null;
    const sum = (k: string) => rows.reduce((a, r) => a + Number(r[k] ?? 0), 0) / n;
    return { cpu: sum('cpu'), mem: sum('mem'), up: sum('up'), down: sum('down') };
  }
}

function cpuTimes() {
  return cpus().reduce(
    (acc, c) => {
      const t = c.times;
      acc.idle += t.idle;
      acc.total += t.user + t.nice + t.sys + t.idle + t.irq;
      return acc;
    },
    { idle: 0, total: 0 },
  );
}

/** MemAvailable (excludes reclaimable cache) when /proc/meminfo exists. */
async function memory(): Promise<{ used: number; total: number }> {
  const info = await readFile('/proc/meminfo', 'utf8').catch(() => '');
  const kb = (k: string) => Number(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(info)?.[1] ?? NaN) * 1024;
  const total = kb('MemTotal');
  const available = kb('MemAvailable');
  return Number.isFinite(total) && Number.isFinite(available) ? { used: total - available, total } : { used: totalmem() - freemem(), total: totalmem() };
}

async function netBytes(): Promise<{ rx: number; tx: number; at: number }> {
  const lines = (await readFile('/proc/net/dev', 'utf8')).split('\n').slice(2);
  let rx = 0;
  let tx = 0;
  for (const line of lines) {
    const [iface, rest] = line.split(':');
    if (!rest || iface!.trim() === 'lo') continue;
    const f = rest.trim().split(/\s+/).map(Number);
    rx += f[0]!;
    tx += f[8]!;
  }
  return { rx, tx, at: Date.now() };
}
