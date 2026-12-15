// Author: RAUSHAN KUMAR CHAUDHARY
import { statfs } from 'node:fs/promises';
import type { HealthState, HostDisk } from '@servix/types';
import { host, link, list, read, readNum, run } from '../fs-util.js';

interface Mount {
  dev: string;
  mountPoint: string;
  fsType: string;
}

/** Host mounts (init's mount namespace), primary mounts only (no bind duplicates). */
async function hostMounts(): Promise<Mount[]> {
  const out: Mount[] = [];
  for (const line of ((await read('/proc/1/mountinfo')) ?? '').split('\n')) {
    const [pre, post] = line.split(' - ');
    if (!pre || !post) continue;
    const f = pre.split(' ');
    if (f[3] !== '/') continue;
    out.push({ dev: f[2]!, mountPoint: f[4]!.replace(/\\040/g, ' '), fsType: post.split(' ')[0]! });
  }
  return out;
}

/** maj:min of a block device plus everything stacked on it (partitions, LVM, LUKS, md). */
async function stackedDevices(block: string): Promise<string[]> {
  const seen = new Set<string>();
  const visit = async (sysPath: string) => {
    const dev = await read(`${sysPath}/dev`);
    if (dev) seen.add(dev);
    for (const h of await list(`${sysPath}/holders`)) await visit(`/sys/class/block/${h}`);
  };
  await visit(`/sys/block/${block}`);
  for (const p of (await list(`/sys/block/${block}`)).filter((d) => d.startsWith(block))) await visit(`/sys/block/${block}/${p}`);
  return [...seen];
}

export interface SmartInfo {
  passed: boolean | null;
  temperatureC: number | null;
  model: string | null;
}

/** SMART health + temperature (smartctl JSON). Slow-ish: cached by the caller. */
export async function smart(block: string): Promise<SmartInfo> {
  const out = await run('smartctl', ['-j', '-H', '-A', '-i', `/dev/${block}`], 15_000);
  try {
    const j = JSON.parse(out ?? '{}') as { smart_status?: { passed?: boolean }; temperature?: { current?: number }; model_name?: string };
    return { passed: j.smart_status?.passed ?? null, temperatureC: j.temperature?.current ?? null, model: j.model_name ?? null };
  } catch {
    return { passed: null, temperatureC: null, model: null };
  }
}

const SKIP = /^(loop|ram|zram|dm-|sr|md|nbd|fd)/;

/** Physical disks with type, interface, largest mounted filesystem and usage. */
export async function collectDisks(smartCache: Map<string, SmartInfo>): Promise<HostDisk[]> {
  const mounts = await hostMounts();
  const disks: HostDisk[] = [];
  for (const block of (await list('/sys/block')).filter((b) => !SKIP.test(b))) {
    const sectors = await readNum(`/sys/block/${block}/size`);
    if (!sectors) continue;
    const path = await link(`/sys/block/${block}`);
    const rotational = (await readNum(`/sys/block/${block}/queue/rotational`)) === 1;
    const usb = path.includes('/usb');
    const kind: HostDisk['kind'] = block.startsWith('nvme') ? 'nvme' : usb ? 'usb' : rotational ? 'hdd' : 'ssd';
    const iface = kind === 'nvme' ? 'NVMe' : usb ? 'USB' : path.includes('/ata') ? 'SATA' : block.startsWith('vd') ? 'VirtIO' : block.startsWith('mmcblk') ? 'eMMC/SD' : 'SCSI';
    const devs = await stackedDevices(block);
    const mine = mounts.filter((m) => devs.includes(m.dev));
    const usage = await Promise.all(
      mine.map(async (m) => {
        try {
          const s = await statfs(host(m.mountPoint));
          return { ...m, capacity: s.blocks * s.bsize, used: (s.blocks - s.bfree) * s.bsize };
        } catch {
          return { ...m, capacity: 0, used: 0 };
        }
      }),
    );
    const main = usage.sort((a, b) => b.capacity - a.capacity)[0];
    const sm = smartCache.get(block);
    const health: HealthState = sm?.passed === true ? 'ok' : sm?.passed === false ? 'critical' : 'unknown';
    const partitions = (await list(`/sys/block/${block}`)).filter((d) => d.startsWith(block)).length;
    disks.push({
      name: block,
      kind,
      model: sm?.model ?? (await read(`/sys/block/${block}/device/model`)) ?? null,
      size: sectors * 512,
      interface: iface,
      health,
      healthText: health === 'ok' ? 'Healthy' : health === 'critical' ? 'Failing' : 'SMART Unavailable',
      temperatureC: sm?.temperatureC ?? null,
      filesystem: main?.fsType ?? null,
      mountPoint: main?.mountPoint ?? null,
      used: main ? main.used : null,
      capacity: main ? main.capacity : null,
      mountedPartitions: new Set(mine.map((m) => m.dev)).size,
      partitions: partitions || 1,
    });
  }
  return disks.sort((a, b) => a.name.localeCompare(b.name));
}

/** Bytes read/written by whole disks since boot (/proc/diskstats, 512-byte sectors; partitions excluded). */
export async function diskIo(): Promise<{ read: number; write: number }> {
  const whole = new Set((await list('/sys/block')).filter((b) => !SKIP.test(b)));
  let r = 0;
  let w = 0;
  for (const line of ((await read('/proc/diskstats')) ?? '').split('\n')) {
    const f = line.trim().split(/\s+/);
    if (!whole.has(f[2] ?? '')) continue;
    r += Number(f[5] ?? 0) * 512;
    w += Number(f[9] ?? 0) * 512;
  }
  return { read: r, write: w };
}
