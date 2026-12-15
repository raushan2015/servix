// Author: RAUSHAN KUMAR CHAUDHARY
import type { BtrfsDevice, BtrfsSubvolume } from '@servix/types';

export interface ShownVolume {
  uuid: string;
  label: string | null;
  usedBytes: number;
  /** "Total devices N": more than are listed when some are missing. */
  totalDevices: number;
  devices: Omit<BtrfsDevice, 'errors'>[];
}

/** `btrfs filesystem show --raw` → every volume the server sees, mounted or not. Pure (tested). */
export function parseBtrfsShow(text: string): ShownVolume[] {
  const out: ShownVolume[] = [];
  for (const block of text.split(/^(?=Label: )/m)) {
    const head = /^Label: (?:'(.*)'|none)\s+uuid: (\S+)/m.exec(block);
    if (!head) continue;
    const devices: ShownVolume['devices'] = [];
    for (const m of block.matchAll(/^\s*devid\s+(\d+)\s+size\s+(\d+)\s+used\s+(\d+)\s+path\s*(\S*)/gm)) {
      const path = m[4] && m[4].startsWith('/') ? m[4] : null;
      devices.push({ devid: Number(m[1]), sizeBytes: Number(m[2]), usedBytes: Number(m[3]), path });
    }
    out.push({
      uuid: head[2]!,
      label: head[1] || null,
      usedBytes: Number(/FS bytes used (\d+)/.exec(block)?.[1] ?? 0),
      totalDevices: Number(/Total devices (\d+)/.exec(block)?.[1] ?? devices.length),
      devices,
    });
  }
  return out;
}

/** `btrfs filesystem df <mount>` → the profile of data and of metadata ('raid1', 'single'). Pure (tested). */
export function parseBtrfsProfiles(text: string): { data: string | null; metadata: string | null } {
  // After a spell with a drive missing a volume holds chunks in two profiles: 'raid1+single'.
  const of = (kind: string) => [...new Set([...text.matchAll(new RegExp(`^${kind}, ([A-Za-z0-9]+):`, 'gm'))].map((m) => m[1]!.toLowerCase()))].join('+') || null;
  return { data: of('Data'), metadata: of('Metadata') };
}

/** `btrfs subvolume list -q <mount>`, with the ids `list -r` gave as read-only. */
export function parseBtrfsSubvolumes(text: string, readOnly: string): BtrfsSubvolume[] {
  const ro = new Set([...readOnly.matchAll(/^ID (\d+) /gm)].map((m) => Number(m[1])));
  const out: BtrfsSubvolume[] = [];
  for (const m of text.matchAll(/^ID (\d+) gen \d+ top level \d+ parent_uuid (\S+)\s+path (.+)$/gm)) {
    out.push({ id: Number(m[1]), path: m[3]!.trim(), snapshot: m[2] !== '-', readOnly: ro.has(Number(m[1])) });
  }
  return out;
}

/** `btrfs scrub status <mount>` → one line for the page, and whether it runs now. */
export function parseBtrfsScrub(text: string): { line: string | null; running: boolean } {
  const status = /^Status:\s+(\S+)/m.exec(text)?.[1];
  if (!status || /no stats available/.test(text)) return { line: null, running: false };
  const started = /^Scrub started:\s+(.+)$/m.exec(text)?.[1]?.trim();
  if (status === 'running') {
    const pct = /\(([\d.]+)%\)/.exec(text)?.[1];
    return { line: `running${pct ? `, ${Math.round(Number(pct))}%` : ''}`, running: true };
  }
  const errors = /^Error summary:\s+(.+)$/m.exec(text)?.[1]?.trim();
  return { line: [status, errors, started].filter(Boolean).join(' · '), running: false };
}

/** `btrfs device stats <mount>` → errors counted per device path. */
export function parseBtrfsStats(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of text.matchAll(/^\[(\S+)\]\.\w+\s+(\d+)$/gm)) out.set(m[1]!, (out.get(m[1]!) ?? 0) + Number(m[2]));
  return out;
}
