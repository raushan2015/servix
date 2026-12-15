// Author: RAUSHAN KUMAR CHAUDHARY
import type { RaidArray, RaidCandidate, RaidOverview } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostWhich } from '../../../host-fs.js';
import { isSystemMount, listDrives, lsblk } from '../../../storage/inventory.js';
import { raidMembers } from '../../../storage/ops.js';
import { heldBy, poolMembers } from '../pool-members.js';
import { raidDetails } from '../real.js';
import { parseMdadmDetail } from './detail.js';

/** The arrays the kernel runs now, each read with `mdadm --detail`. */
export async function listArrays(): Promise<(RaidArray & { uuid: string | null })[]> {
  const mdstat = (await hostCmd(['cat', '/proc/mdstat'], 5000)).out;
  const names = [...mdstat.matchAll(/^(md\S+)\s*:/gm)].map((m) => m[1]!);
  const out: (RaidArray & { uuid: string | null })[] = [];
  for (const name of names) {
    const path = `/dev/${name}`;
    const d = await hostCmd(['mdadm', '--detail', path], 15_000);
    if (d.code !== 0 && !d.out.trim()) continue;
    // What is on the array: its own file system, or volumes stacked on it.
    const blk = (await lsblk(path).catch(() => []))[0];
    const mounts = blk ? [...blk.mountpoints, ...(blk.children ?? []).flatMap((c) => c.mountpoints)].filter((m): m is string => !!m) : [];
    out.push({ name, path, ...parseMdadmDetail(d.out), mountPoint: mounts[0] ?? null, fsType: blk?.fstype ?? blk?.children?.find((c) => c.fstype)?.fstype ?? null, system: mounts.some((m) => isSystemMount(m)) });
  }
  return out;
}

const size = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);

/** Drives and partitions that may go into an array or pool: not the system's, not mounted, in no array, pool or volume. */
export async function raidCandidates(): Promise<RaidCandidate[]> {
  const [drives, mdstat, pools] = await Promise.all([listDrives(false), hostCmd(['cat', '/proc/mdstat'], 5000), poolMembers()]);
  const members = raidMembers(mdstat.out);
  const taken = (path: string) => members.has(path.replace('/dev/', '')) || !!heldBy(pools, path);
  const out: RaidCandidate[] = [];
  for (const d of drives) {
    if (d.system || d.typeLabel === 'RAID array') continue;
    const parts = d.partitions.filter((p) => p.path !== d.path);
    const idle = !d.partitions.some((p) => p.mountPoint) && !taken(d.path) && !parts.some((p) => taken(p.path));
    const what = d.model ?? d.typeLabel;
    if (idle) out.push({ path: d.path, sizeBytes: d.sizeBytes, description: `${what} · ${size(d.sizeBytes)}${d.fileSystems.length ? ` · holds ${d.fileSystems.join(', ')}` : parts.length ? ` · ${parts.length} partition${parts.length === 1 ? '' : 's'}` : ' · empty'}` });
    if (taken(d.path)) continue;
    for (const p of parts) {
      if (p.mountPoint || p.system || taken(p.path)) continue;
      out.push({ path: p.path, sizeBytes: p.sizeBytes, description: `Partition of ${what} · ${size(p.sizeBytes)}${p.fsType ? ` · holds ${p.fsType}` : ' · empty'}` });
    }
  }
  return out;
}

/** GET /v1/backup/raid — arrays, what can be added to them, and the server's own report. */
export async function raidOverview(): Promise<RaidOverview> {
  const installed = !!(await hostWhich('mdadm'));
  const [arrays, candidates, report] = await Promise.all([installed ? listArrays() : Promise.resolve([]), raidCandidates(), raidDetails()]);
  return { installed, arrays: arrays.map(({ uuid: _uuid, ...a }) => a), candidates, text: report.text };
}
