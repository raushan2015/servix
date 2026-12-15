// Author: RAUSHAN KUMAR CHAUDHARY
import type { ZfsImportable, ZfsOverview, ZfsPool } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostWhich } from '../../../host-fs.js';
import { isSystemMount } from '../../../storage/inventory.js';
import { raidCandidates } from '../raid/overview.js';
import { parseZfsList, parseZfsSnapshots, parseZpoolImport, parseZpoolList, parseZpoolStatus, zfsStatus } from './parse.js';

export const zfsInstalled = async () => !!(await hostWhich('zpool'));

/** The pools in use, each with its devices, datasets and snapshots. */
export async function listPools(): Promise<ZfsPool[]> {
  const [list, status, datasets, snaps] = await Promise.all([
    hostCmd(['zpool', 'list', '-Hp', '-o', 'name,size,alloc,free,health'], 20_000),
    hostCmd(['zpool', 'status', '-P'], 20_000),
    hostCmd(['zfs', 'list', '-Hp', '-t', 'filesystem,volume', '-o', 'name,used,avail,mountpoint,mounted,compression,quota'], 20_000),
    hostCmd(['zfs', 'list', '-Hp', '-t', 'snapshot', '-s', 'creation', '-o', 'name,used,creation'], 20_000),
  ]);
  if (list.code !== 0) return [];
  const detail = new Map(parseZpoolStatus(status.out).map((s) => [s.name, s]));
  const allDatasets = parseZfsList(datasets.out);
  const allSnaps = parseZfsSnapshots(snaps.out);
  const inPool = (pool: string, name: string) => name === pool || name.startsWith(`${pool}/`);
  return parseZpoolList(list.out).map((p) => {
    const d = detail.get(p.name);
    const own = allDatasets.filter((x) => inPool(p.name, x.name));
    return {
      name: p.name,
      status: zfsStatus(p.health),
      health: p.health,
      sizeBytes: p.sizeBytes,
      usedBytes: p.usedBytes,
      freeBytes: p.freeBytes,
      layout: d?.layout ?? 'Unknown',
      devices: d?.devices ?? [],
      scan: d?.scan ?? null,
      busy: d?.busy ?? null,
      problem: d?.problem ?? null,
      datasets: own,
      snapshots: allSnaps.filter((s) => inPool(p.name, s.dataset)),
      system: own.some((x) => x.mounted && isSystemMount(x.mountPoint)),
    };
  });
}

// Looking for pools to import reads every drive's label: once in a while is enough.
let importable: { at: number; pools: ZfsImportable[] } = { at: 0, pools: [] };
export const forgetImportable = () => void (importable.at = 0);

async function listImportable(): Promise<ZfsImportable[]> {
  if (Date.now() - importable.at < 30_000) return importable.pools;
  const r = await hostCmd(['zpool', 'import'], 30_000);
  importable = { at: Date.now(), pools: parseZpoolImport(r.out) };
  return importable.pools;
}

/** GET /v1/backup/zfs */
export async function zfsOverview(): Promise<ZfsOverview> {
  const installed = await zfsInstalled();
  const [pools, found, candidates] = await Promise.all([installed ? listPools() : Promise.resolve([]), installed ? listImportable() : Promise.resolve([]), raidCandidates()]);
  return { installed, pools, importable: found.filter((f) => !pools.some((p) => p.name === f.name)), candidates };
}
