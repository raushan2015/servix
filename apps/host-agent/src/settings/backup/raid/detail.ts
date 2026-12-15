// Author: RAUSHAN KUMAR CHAUDHARY
import type { RaidArray, RaidMember } from '@servix/types';

type Parsed = Pick<RaidArray, 'level' | 'status' | 'state' | 'sizeBytes' | 'raidDevices' | 'members' | 'progress'> & { uuid: string | null };

const field = (text: string, name: string) => new RegExp(`^\\s*${name} : (.*)$`, 'm').exec(text)?.[1]?.trim() ?? '';

/** `mdadm --detail /dev/mdN` → level, state, size and every member with its state. Pure (tested). */
export function parseMdadmDetail(text: string): Parsed {
  const state = field(text, 'State');
  const members: RaidMember[] = [];
  // "   3   7   13   1   spare rebuilding   /dev/loop13" — a missing slot reads "removed" and has no device.
  for (const m of text.matchAll(/^\s*(?:\d+|-)\s+\d+\s+\d+\s+(?:\d+|-)\s+(.*?)\s+(\/dev\/\S+)\s*$/gm)) {
    const words = m[1]!;
    members.push({ device: m[2]!, state: /faulty/.test(words) ? 'faulty' : /rebuilding/.test(words) ? 'rebuilding' : /spare/.test(words) ? 'spare' : 'active' });
  }
  // "Rebuild Status : 12% complete", also Resync / Check / Reshape.
  const p = /^\s*(Rebuild|Resync|Check|Reshape) Status : (\d+)%/m.exec(text);
  const status: RaidArray['status'] = /inactive/.test(state) ? 'Inactive' : /FAILED/.test(state) ? 'Failed' : /recovering|reshap/.test(state) ? 'Rebuilding' : /degraded/.test(state) ? 'Degraded' : state ? 'Healthy' : 'Inactive';
  return {
    level: field(text, 'Raid Level') || 'unknown',
    status,
    state,
    // "Array Size : 203776 (199.00 MiB 208.67 MB)" — 1 KiB blocks.
    sizeBytes: (Number(/^\d+/.exec(field(text, 'Array Size'))?.[0]) || 0) * 1024,
    raidDevices: Number(field(text, 'Raid Devices')) || members.length,
    members,
    progress: p ? `${p[1]} ${p[2]}%` : null,
    uuid: field(text, 'UUID') || null,
  };
}

/** Drives a level needs at least. */
export const MIN_DRIVES: Record<string, number> = { raid0: 2, raid1: 2, raid5: 3, raid6: 4, raid10: 4 };

/**
 * Whether one more working drive can be taken out while the array keeps its
 * data. RAID 10 survives a second loss only when it is in another mirror
 * pair, which this does not look into: one missing drive is the limit.
 */
export function canLoseDrive(a: Pick<RaidArray, 'level' | 'raidDevices' | 'members'>): boolean {
  const working = a.members.filter((m) => m.state === 'active').length;
  const missing = a.raidDevices - working;
  if (a.level === 'raid1') return working > 1;
  if (a.level === 'raid5' || a.level === 'raid4' || a.level === 'raid10') return missing < 1;
  if (a.level === 'raid6') return missing < 2;
  return false;
}

/** mdadm.conf without the ARRAY line of this UUID, and with `line` added when given. Pure (tested). */
export function withArrayLine(conf: string, uuid: string, line: string | null): string {
  const kept = conf.split('\n').filter((l) => !(/^\s*ARRAY\s/.test(l) && l.toLowerCase().includes(uuid.toLowerCase())));
  while (kept.length && !kept[kept.length - 1]!.trim()) kept.pop();
  if (line) kept.push(line.trim());
  return kept.length ? `${kept.join('\n')}\n` : '';
}
