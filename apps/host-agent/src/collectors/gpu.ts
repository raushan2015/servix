// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostGpu } from '@servix/types';
import { list, readNum } from '../fs-util.js';
import { hostCmd } from '../host-cmd.js';

const MIB = 1024 * 1024;

function parseMetric(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  if (!cleaned || /^(\[?N\/A\]?|\[?Not Supported\]?|Unknown)$/i.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** Parse CSV output from `nvidia-smi --query-gpu=index,name,utilization.gpu,memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits`. */
export function parseNvidiaSmiCsv(out: string): HostGpu[] {
  const gpus: HostGpu[] = [];
  for (const line of out.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(',').map((p) => p.trim());
    if (parts.length < 2) continue;
    const index = Number(parts[0]);
    if (!Number.isInteger(index) || index < 0) continue;
    const model = parts[1] || 'NVIDIA GPU';
    const utilizationPct = parseMetric(parts[2]);
    const memUsedMib = parseMetric(parts[3]);
    const memTotalMib = parseMetric(parts[4]);
    const temperatureC = parseMetric(parts[5]);
    gpus.push({
      index,
      vendor: 'NVIDIA',
      model,
      utilizationPct,
      memoryUsedBytes: memUsedMib == null ? null : Math.round(memUsedMib * MIB),
      memoryTotalBytes: memTotalMib == null ? null : Math.round(memTotalMib * MIB),
      temperatureC,
    });
  }
  return gpus;
}

/** Parse `lspci -mm` lines for display/VGA/3D controllers when vendor tools are absent. */
export function parseLspciGpus(out: string): HostGpu[] {
  const gpus: HostGpu[] = [];
  for (const line of out.split('\n')) {
    if (!/"(?:VGA compatible controller|3D controller|Display controller)"/i.test(line)) continue;
    const fields = [...line.matchAll(/"([^"]*)"/g)].map((m) => m[1] ?? '');
    // lspci -mm fields: [class, vendor, device, ...]
    const vendor = fields[1]?.trim() || 'Unknown';
    const device = fields[2]?.trim() || 'GPU';
    gpus.push({
      index: gpus.length,
      vendor: vendor.includes('NVIDIA') ? 'NVIDIA' : vendor.includes('AMD') || vendor.includes('ATI') ? 'AMD' : vendor.includes('Intel') ? 'Intel' : vendor,
      model: device,
      utilizationPct: null,
      memoryUsedBytes: null,
      memoryTotalBytes: null,
      temperatureC: null,
    });
  }
  return gpus;
}

async function amdSysfsMetrics(cardIndex: number): Promise<Partial<HostGpu>> {
  const base = `/sys/class/drm/card${cardIndex}/device`;
  const [busy, vramUsed, vramTotal] = await Promise.all([
    readNum(`${base}/gpu_busy_percent`),
    readNum(`${base}/mem_info_vram_used`),
    readNum(`${base}/mem_info_vram_total`),
  ]);
  return {
    utilizationPct: busy,
    memoryUsedBytes: vramUsed,
    memoryTotalBytes: vramTotal,
  };
}

/** Detect GPU devices and metrics when supported; returns empty array when no GPU is detected. */
export async function collectGpus(): Promise<HostGpu[]> {
  const nvsmi = await hostCmd(
    ['nvidia-smi', '--query-gpu=index,name,utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'],
    4_000,
  );
  if (nvsmi.code === 0 && nvsmi.out.trim()) {
    const parsed = parseNvidiaSmiCsv(nvsmi.out);
    if (parsed.length) return parsed;
  }

  const lspci = await hostCmd(['lspci', '-mm'], 4_000);
  if (lspci.code !== 0 || !lspci.out.trim()) return [];
  const detected = parseLspciGpus(lspci.out);
  if (!detected.length) return [];

  const cards = (await list('/sys/class/drm')).filter((c) => /^card\d+$/.test(c));
  if (cards.length) {
    for (let i = 0; i < detected.length; i++) {
      const card = detected[i]!;
      if (card.vendor === 'AMD') {
        const extra = await amdSysfsMetrics(i);
        Object.assign(card, extra);
      }
    }
  }
  return detected;
}
