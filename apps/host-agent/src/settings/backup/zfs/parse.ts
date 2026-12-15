// Author: RAUSHAN KUMAR CHAUDHARY
import type { ZfsDataset, ZfsDevice, ZfsImportable, ZfsPool, ZfsSnapshot } from '@servix/types';

type Status = Pick<ZfsPool, 'name' | 'health' | 'devices' | 'scan' | 'busy' | 'problem' | 'layout'>;

const GROUP = /^(mirror|raidz[123]|draid\S*)-\d+$/;
const SECTIONS: Record<string, ZfsDevice['role']> = { spares: 'spare', logs: 'log', cache: 'cache', special: 'data', dedup: 'data' };
const LAYOUT: Record<string, string> = { mirror: 'Mirror', raidz1: 'RAID-Z1', raidz2: 'RAID-Z2', raidz3: 'RAID-Z3', stripe: 'Stripe' };

/** A header field that may run over several indented lines ("status:", "scan:"). */
function field(block: string, name: string): string | null {
  const m = new RegExp(`^\\s*${name}: (.*(?:\\n\\t(?!NAME).*)*)`, 'm').exec(block);
  return m ? m[1]!.replace(/\n\s+/g, ' ').trim() : null;
}

/** `zpool status -P` → every pool with its devices, grouped the way the pool is built. Pure (tested). */
export function parseZpoolStatus(text: string): Status[] {
  const out: Status[] = [];
  for (const block of text.split(/^(?=\s*pool: )/m)) {
    const name = /^\s*pool: (\S+)/m.exec(block)?.[1];
    if (!name) continue;
    const devices: ZfsDevice[] = [];
    let role: ZfsDevice['role'] = 'data';
    let group = 'stripe';
    const config = (block.split(/^config:\s*$/m)[1] ?? '').split(/^errors:/m)[0]!;
    for (const line of config.split('\n')) {
      const m = /^\t( *)(\S+)(?:\s+(\S+)(?:\s+(\d+)\s+(\d+)\s+(\d+))?)?\s*(.*)$/.exec(line);
      if (!m || m[2] === 'NAME') continue;
      const depth = m[1]!.length;
      const word = m[2]!;
      if (depth === 0) {
        // The pool's own line, or the start of "spares" / "logs" / "cache".
        if (word in SECTIONS) role = SECTIONS[word]!;
        group = 'stripe';
        continue;
      }
      if (GROUP.test(word)) {
        group = word;
        continue;
      }
      // "replacing-0" and "spare-0" only wrap the drives being swapped.
      if (/^(replacing|spare)-\d+$/.test(word)) continue;
      if (depth === 2) group = 'stripe';
      devices.push({
        name: word,
        state: m[3] ?? 'UNKNOWN',
        group: role === 'data' ? group : role,
        role,
        errors: Number(m[4] ?? 0) + Number(m[5] ?? 0) + Number(m[6] ?? 0),
        note: m[7]!.trim() || null,
      });
    }
    const scan = field(block, 'scan');
    const kinds = new Set(devices.filter((d) => d.role === 'data').map((d) => d.group.replace(/-\d+$/, '')));
    out.push({
      name,
      health: /^\s*state: (\S+)/m.exec(block)?.[1] ?? 'UNKNOWN',
      devices,
      scan: scan && !/^none requested/.test(scan) ? scan : null,
      busy: scan && /scrub in progress/.test(scan) ? 'scrub' : scan && /resilver in progress/.test(scan) ? 'resilver' : null,
      problem: field(block, 'status'),
      layout: kinds.size === 1 ? (LAYOUT[[...kinds][0]!] ?? [...kinds][0]!) : kinds.size ? 'Mixed' : 'Unknown',
    });
  }
  return out;
}

export const zfsStatus = (health: string): ZfsPool['status'] =>
  health === 'ONLINE' ? 'Healthy' : health === 'DEGRADED' ? 'Degraded' : health === 'FAULTED' || health === 'SUSPENDED' ? 'Faulted' : health === 'OFFLINE' ? 'Offline' : 'Unavailable';

const num = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : 0);
const rows = (text: string) => text.split('\n').filter(Boolean).map((l) => l.split('\t'));

/** `zpool list -Hp -o name,size,alloc,free,health` */
export function parseZpoolList(text: string): { name: string; sizeBytes: number; usedBytes: number; freeBytes: number; health: string }[] {
  return rows(text).filter((r) => r.length >= 5).map((r) => ({ name: r[0]!, sizeBytes: num(r[1]), usedBytes: num(r[2]), freeBytes: num(r[3]), health: r[4]! }));
}

/** `zfs list -Hp -t filesystem,volume -o name,used,avail,mountpoint,mounted,compression,quota` */
export function parseZfsList(text: string): ZfsDataset[] {
  return rows(text).filter((r) => r.length >= 7).map((r) => ({
    name: r[0]!,
    usedBytes: num(r[1]),
    availBytes: num(r[2]),
    mountPoint: r[3]!.startsWith('/') ? r[3]! : null,
    mounted: r[4] === 'yes',
    compression: r[5]!,
    quotaBytes: num(r[6]) || null,
  }));
}

/** `zfs list -Hp -t snapshot -o name,used,creation` */
export function parseZfsSnapshots(text: string): ZfsSnapshot[] {
  return rows(text).filter((r) => r.length >= 3 && r[0]!.includes('@')).map((r) => ({ name: r[0]!, dataset: r[0]!.split('@')[0]!, usedBytes: num(r[1]), createdAt: new Date(num(r[2]) * 1000).toISOString() }));
}

/** `zpool import` with no pool named: what is on the drives and not in use. */
export function parseZpoolImport(text: string): ZfsImportable[] {
  const out: ZfsImportable[] = [];
  for (const block of text.split(/^(?=\s*pool: )/m)) {
    const name = /^\s*pool: (\S+)/m.exec(block)?.[1];
    const id = /^\s*id: (\d+)/m.exec(block)?.[1];
    if (name && id) out.push({ name, id, state: /^\s*state: (\S+)/m.exec(block)?.[1] ?? 'UNKNOWN' });
  }
  return out;
}
