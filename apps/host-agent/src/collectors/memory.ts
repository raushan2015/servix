// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostMemory } from '@servix/types';
import { read, run } from '../fs-util.js';

export async function readMeminfo(): Promise<{ total: number; available: number; swapTotal: number; swapFree: number }> {
  const t = (await read('/proc/meminfo')) ?? '';
  const kb = (k: string) => Number(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(t)?.[1] ?? 0) * 1024;
  return { total: kb('MemTotal'), available: kb('MemAvailable'), swapTotal: kb('SwapTotal'), swapFree: kb('SwapFree') };
}

/** RAM generation and installed size from SMBIOS (dmidecode type 17), detected once. */
export async function memoryModules(): Promise<{ type: string | null; installed: number | null }> {
  const out = (await run('dmidecode', ['--type', '17'])) ?? '';
  const types = [...out.matchAll(/^\s*Type:\s*(DDR\d?\w*|LPDDR\d\w*|SDRAM)\s*$/gm)].map((m) => m[1]!);
  const unit: Record<string, number> = { MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 };
  const sizes = [...out.matchAll(/^\s*Size:\s*(\d+)\s*(MB|GB|TB)\s*$/gm)].map((m) => Number(m[1]) * unit[m[2]!]!);
  return { type: types[0] ?? null, installed: sizes.length ? sizes.reduce((a, b) => a + b, 0) : null };
}

/** Linux PSI: share of time some tasks stalled on memory in the last 10 s. */
async function pressure(): Promise<number | null> {
  const t = await read('/proc/pressure/memory');
  const v = t ? /some avg10=([\d.]+)/.exec(t)?.[1] : undefined;
  return v == null ? null : Number(v);
}

export async function collectMemory(mod: { type: string | null; installed: number | null }): Promise<HostMemory> {
  const m = await readMeminfo();
  const used = m.total - m.available;
  const p = await pressure();
  return {
    total: m.total,
    used,
    available: m.available,
    usedPct: m.total ? Math.round((used / m.total) * 1000) / 10 : 0,
    type: mod.type,
    installed: mod.installed,
    swapTotal: m.swapTotal,
    swapUsed: m.swapTotal - m.swapFree,
    pressurePct: p,
    pressure: p == null ? 'unknown' : p < 1 ? 'low' : p < 10 ? 'moderate' : 'high',
  };
}
