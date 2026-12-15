// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostCpu } from '@servix/types';
import { list, read, readNum } from '../fs-util.js';

export interface CpuStatic {
  model: string;
  cores: number;
  threads: number;
  maxFrequencyMhz: number | null;
}

/** Model and topology from /proc/cpuinfo (x86 and ARM). */
export async function cpuStatic(): Promise<CpuStatic> {
  const info = (await read('/proc/cpuinfo')) ?? '';
  const blocks = info.split(/\n\s*\n/);
  const field = (b: string, k: string) => new RegExp(`^${k}\\s*:\\s*(.*)$`, 'm').exec(b)?.[1]?.trim();
  const model =
    field(info, 'model name') ?? field(info, 'Hardware') ?? field(info, 'Model') ?? (await read('/sys/firmware/devicetree/base/model')) ?? 'Unknown CPU';
  const threads = blocks.filter((b) => field(b, 'processor') != null).length || 1;
  const coresSet = new Set(blocks.map((b) => `${field(b, 'physical id') ?? 0}:${field(b, 'core id') ?? field(b, 'processor')}`));
  const maxKhz = await readNum('/sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_max_freq');
  return {
    model: model.replace(/\(R\)|\(TM\)/g, '').replace(/\s+CPU\s+@.*$/, '').replace(/\s+/g, ' ').trim(),
    cores: Math.min(coresSet.size, threads),
    threads,
    maxFrequencyMhz: maxKhz ? Math.round(maxKhz / 1000) : null,
  };
}

/** Average current frequency across cores (cpufreq, else /proc/cpuinfo "cpu MHz"). */
export async function currentFrequency(): Promise<number | null> {
  const cpus = (await list('/sys/devices/system/cpu')).filter((d) => /^cpu\d+$/.test(d));
  const khz = (await Promise.all(cpus.map((c) => readNum(`/sys/devices/system/cpu/${c}/cpufreq/scaling_cur_freq`)))).filter((v): v is number => v != null);
  if (khz.length) return Math.round(khz.reduce((a, b) => a + b, 0) / khz.length / 1000);
  const mhz = [...((await read('/proc/cpuinfo')) ?? '').matchAll(/^cpu MHz\s*:\s*([\d.]+)/gm)].map((m) => Number(m[1]));
  return mhz.length ? Math.round(mhz.reduce((a, b) => a + b, 0) / mhz.length) : null;
}

/** Busy % between two /proc/stat readings. */
export class CpuMeter {
  private prev: { idle: number; total: number } | null = null;
  pct = 0;

  async sample(): Promise<number> {
    const line = ((await read('/proc/stat')) ?? '').split('\n')[0]!;
    const v = line.trim().split(/\s+/).slice(1).map(Number);
    const idle = (v[3] ?? 0) + (v[4] ?? 0);
    const total = v.slice(0, 8).reduce((a, b) => a + b, 0);
    if (this.prev && total > this.prev.total) this.pct = Math.round((1 - (idle - this.prev.idle) / (total - this.prev.total)) * 1000) / 10;
    this.prev = { idle, total };
    return this.pct;
  }
}

export type { HostCpu };
