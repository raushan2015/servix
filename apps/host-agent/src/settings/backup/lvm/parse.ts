// Author: RAUSHAN KUMAR CHAUDHARY
import type { LvmGroup, LvmVolume } from '@servix/types';

type Row = Record<string, string>;

/** The rows of one `--reportformat json` report ('vg', 'pv' or 'lv'). Pure (tested). */
export function lvmRows(json: string, kind: 'vg' | 'pv' | 'lv'): Row[] {
  try {
    const doc = JSON.parse(json) as { report?: Record<string, Row[]>[] };
    return (doc.report ?? []).flatMap((r) => r[kind] ?? []);
  } catch {
    return [];
  }
}

const n = (v: string | undefined) => Number(v) || 0;

/** Groups with their devices and volumes from the three reports (sizes in bytes). Pure (tested). */
export function buildGroups(vgs: Row[], pvs: Row[], lvs: Row[]): (Omit<LvmGroup, 'volumes' | 'system'> & { volumes: Pick<LvmVolume, 'name' | 'path' | 'sizeBytes' | 'snapshotOf' | 'snapshotUsedPercent'>[] })[] {
  return vgs.map((g) => ({
    name: g.vg_name!,
    sizeBytes: n(g.vg_size),
    freeBytes: n(g.vg_free),
    devices: pvs.filter((p) => p.vg_name === g.vg_name).map((p) => ({ path: p.pv_name!, sizeBytes: n(p.pv_size), freeBytes: n(p.pv_free) })),
    volumes: lvs
      // Thin pools and their hidden parts are not volumes one stores files on.
      .filter((l) => l.vg_name === g.vg_name && !/^[te]/.test(l.lv_attr ?? '') && !l.lv_name!.startsWith('['))
      .map((l) => ({
        name: l.lv_name!,
        path: l.lv_path || `/dev/${g.vg_name}/${l.lv_name}`,
        sizeBytes: n(l.lv_size),
        snapshotOf: l.origin || null,
        snapshotUsedPercent: l.origin && l.snap_percent ? Math.round(Number(l.snap_percent)) : null,
      })),
  }));
}
