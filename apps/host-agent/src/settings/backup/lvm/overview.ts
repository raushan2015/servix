// Author: RAUSHAN KUMAR CHAUDHARY
import type { LvmGroup, LvmOverview } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostWhich } from '../../../host-fs.js';
import { isSystemMount } from '../../../storage/inventory.js';
import { raidCandidates } from '../raid/overview.js';
import { buildGroups, lvmRows } from './parse.js';

export const lvmInstalled = async () => !!(await hostWhich('vgs'));

const report = (tool: string, fields: string) => hostCmd([tool, '--reportformat', 'json', '--units', 'b', '--nosuffix', '-o', fields], 20_000);

interface Blk {
  fstype: string | null;
  uuid: string | null;
  mountpoints: (string | null)[];
  fsused: number | null;
}

/** File system, mount point and use of each volume, by its path. */
async function fileSystems(paths: string[]): Promise<Map<string, Blk>> {
  const out = new Map<string, Blk>();
  await Promise.all(
    paths.map(async (p) => {
      const r = await hostCmd(['lsblk', '-J', '-b', '-d', '-o', 'FSTYPE,UUID,MOUNTPOINTS,FSUSED', p], 10_000);
      try {
        const b = (JSON.parse(r.out) as { blockdevices: Blk[] }).blockdevices[0];
        if (b) out.set(p, b);
      } catch {
        // An inactive volume has no device to ask.
      }
    }),
  );
  return out;
}

export async function listGroups(): Promise<(LvmGroup & { uuids: Map<string, string | null> })[]> {
  const [vgs, pvs, lvs] = await Promise.all([report('vgs', 'vg_name,vg_size,vg_free'), report('pvs', 'pv_name,vg_name,pv_size,pv_free'), report('lvs', 'lv_name,vg_name,lv_size,lv_attr,origin,snap_percent,lv_path')]);
  if (vgs.code !== 0) return [];
  const groups = buildGroups(lvmRows(vgs.out, 'vg'), lvmRows(pvs.out, 'pv'), lvmRows(lvs.out, 'lv'));
  const fs = await fileSystems(groups.flatMap((g) => g.volumes.map((v) => v.path)));
  return groups.map((g) => {
    const volumes = g.volumes.map((v) => {
      const b = fs.get(v.path);
      const mounts = (b?.mountpoints ?? []).filter((m): m is string => !!m);
      const mountPoint = mounts.sort((a, c) => a.length - c.length)[0] ?? null;
      return { ...v, fsType: b?.fstype ?? null, mountPoint: mountPoint === '[SWAP]' ? 'swap' : mountPoint, usedBytes: b?.fsused ?? null, system: mounts.some((m) => isSystemMount(m)) };
    });
    return { ...g, volumes, system: volumes.some((v) => v.system), uuids: new Map(g.volumes.map((v) => [v.name, fs.get(v.path)?.uuid ?? null])) };
  });
}

/** GET /v1/backup/lvm */
export async function lvmOverview(): Promise<LvmOverview> {
  const installed = await lvmInstalled();
  const [groups, candidates] = await Promise.all([installed ? listGroups() : Promise.resolve([]), raidCandidates()]);
  return { installed, groups: groups.map(({ uuids: _uuids, ...g }) => g), candidates };
}
