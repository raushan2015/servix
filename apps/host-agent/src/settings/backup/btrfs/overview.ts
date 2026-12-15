// Author: RAUSHAN KUMAR CHAUDHARY
import type { BtrfsOverview, BtrfsVolume } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostWhich } from '../../../host-fs.js';
import { isSystemMount } from '../../../storage/inventory.js';
import { raidCandidates } from '../raid/overview.js';
import { parseBtrfsProfiles, parseBtrfsScrub, parseBtrfsShow, parseBtrfsStats, parseBtrfsSubvolumes } from './parse.js';

export const btrfsInstalled = async () => !!(await hostWhich('btrfs'));

/** uuid → where each volume is mounted (its top level first, then the shortest path). */
async function mountPoints(): Promise<Map<string, string[]>> {
  const r = await hostCmd(['findmnt', '-rn', '-t', 'btrfs', '-o', 'UUID,FSROOT,TARGET'], 10_000);
  const rows = r.out.split('\n').map((l) => l.split(' ')).filter((c) => c.length >= 3).map((c) => ({ uuid: c[0]!, root: c[1]!, target: c.slice(2).join(' ').replace(/\\x20/g, ' ') }));
  rows.sort((a, b) => Number(b.root === '/') - Number(a.root === '/') || a.target.length - b.target.length);
  const out = new Map<string, string[]>();
  for (const m of rows) out.set(m.uuid, [...(out.get(m.uuid) ?? []), m.target]);
  return out;
}

/** Every Btrfs volume the server sees. What needs a mounted volume (profiles, subvolumes, scrub) is read when it is. */
export async function listVolumes(): Promise<BtrfsVolume[]> {
  const [show, mounts] = await Promise.all([hostCmd(['btrfs', 'filesystem', 'show', '--raw'], 20_000), mountPoints()]);
  if (show.code !== 0) return [];
  return Promise.all(
    parseBtrfsShow(show.out).map(async (v): Promise<BtrfsVolume> => {
      const all = mounts.get(v.uuid) ?? [];
      const mp = all[0] ?? null;
      const base = {
        uuid: v.uuid,
        label: v.label,
        missing: Math.max(0, v.totalDevices - v.devices.filter((d) => d.path).length),
        sizeBytes: v.devices.reduce((s, d) => s + d.sizeBytes, 0),
        usedBytes: v.usedBytes,
        mountPoint: mp,
        system: all.some((m) => isSystemMount(m)),
      };
      if (!mp) return { ...base, devices: v.devices.map((d) => ({ ...d, errors: 0 })), dataProfile: null, metadataProfile: null, subvolumes: [], scrub: null, busy: null };
      const [df, subs, ro, scrub, balance, stats] = await Promise.all([
        hostCmd(['btrfs', 'filesystem', 'df', mp], 15_000),
        hostCmd(['btrfs', 'subvolume', 'list', '-q', mp], 15_000),
        hostCmd(['btrfs', 'subvolume', 'list', '-r', mp], 15_000),
        hostCmd(['btrfs', 'scrub', 'status', mp], 15_000),
        hostCmd(['btrfs', 'balance', 'status', mp], 15_000),
        hostCmd(['btrfs', 'device', 'stats', mp], 15_000),
      ]);
      const profiles = parseBtrfsProfiles(df.out);
      const s = parseBtrfsScrub(scrub.out);
      const errors = parseBtrfsStats(stats.out);
      return {
        ...base,
        devices: v.devices.map((d) => ({ ...d, errors: (d.path && errors.get(d.path)) || 0 })),
        dataProfile: profiles.data,
        metadataProfile: profiles.metadata,
        subvolumes: parseBtrfsSubvolumes(subs.out, ro.out),
        scrub: s.line,
        busy: /is running|is paused/.test(balance.out) ? 'balance' : s.running ? 'scrub' : null,
      };
    }),
  );
}

/** GET /v1/backup/btrfs */
export async function btrfsOverview(): Promise<BtrfsOverview> {
  const installed = await btrfsInstalled();
  const [volumes, candidates] = await Promise.all([installed ? listVolumes() : Promise.resolve([]), raidCandidates()]);
  return { installed, volumes, candidates };
}
