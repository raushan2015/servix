// Author: RAUSHAN KUMAR CHAUDHARY
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { hostCmd } from '../../host-cmd.js';
import { host } from '../../fs-util.js';

export interface RealBackup {
  id: string;
  name: string;
  type: string;
  date: string;
  sizeBytes: number;
  status: 'Success' | 'Failed';
  source: string;
}

const TOOLS = ['restic', 'borg', 'borgmatic', 'duplicity', 'timeshift', 'rsnapshot'] as const;

const fmt = (bytes: number) => (bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`);

/** Which backup programs exist on this host. */
export async function detectTools(): Promise<string[]> {
  const out: string[] = [];
  for (const t of TOOLS) {
    const r = await hostCmd(['sh', '-c', `command -v ${t}`], 5000);
    if (r.code === 0) out.push(t);
  }
  return out;
}


/** Real backup files in /var/backups — dpkg/apt rotate copies there on every Debian-family host. */
async function varBackups(): Promise<RealBackup[]> {
  const out: RealBackup[] = [];
  let names: string[] = [];
  try {
    names = await readdir(host('/var/backups'));
  } catch {
    return out;
  }
  for (const name of names) {
    try {
      const s = await stat(join(host('/var/backups'), name));
      if (!s.isFile()) continue;
      out.push({
        id: `/var/backups/${name}`,
        name,
        type: /\.tar(\.\d+(\.gz)?)?$/.test(name) ? 'Archive' : /\.gz(\.\d+)?$/.test(name) ? 'Archive' : 'State',
        date: s.mtime.toISOString(),
        sizeBytes: s.size,
        status: 'Success',
        source: '/var/backups',
      });
    } catch {
      /* unreadable entry */
    }
  }
  return out.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 30);
}

/** timeshift snapshots (`timeshift --list --machine-readable` or the snapshot dirs). */
async function timeshiftBackups(): Promise<RealBackup[]> {
  const r = await hostCmd(['timeshift', '--list', '--raw'], 15_000);
  if (r.code !== 0 || !r.out.trim()) return [];
  const out: RealBackup[] = [];
  const names = /\S+\/timeshift\/snapshots\/(\S+\/)*/.exec(r.out) ?? [];
  void names;
  // --raw prints: name|tags|device|UUID|date|type|size
  for (const line of r.out.trim().split('\n')) {
    const f = line.split('|');
    if (f.length < 7 || !/^\d{4}-\d{2}-\d{2}/.test(f[4] ?? '')) continue;
    out.push({ id: `timeshift/${f[0]}`, name: `timeshift ${f[0]}`, type: f[5] === 'O' ? 'Full' : 'Incremental', date: f[4]!, sizeBytes: 0, status: 'Success', source: 'timeshift' });
  }
  return out;
}

/** btrfs/zfs system snapshots, when the filesystem keeps them. */
async function fsSnapshots(): Promise<RealBackup[]> {
  const out: RealBackup[] = [];
  const zfs = await hostCmd(['zfs', 'list', '-t', 'snapshot', '-Hpo', 'name,creation'], 10_000);
  if (zfs.code === 0) {
    for (const line of zfs.out.trim().split('\n')) {
      if (!line.trim()) continue;
      const [name, created] = line.split('\t');
      if (name) out.push({ id: name, name: name.split('@').pop() ?? name, type: 'Snapshot', date: new Date(Number(created) * 1000 || created || Date.now()).toISOString(), sizeBytes: 0, status: 'Success', source: 'zfs' });
    }
    return out;
  }
  const btrfs = await hostCmd(['sh', '-c', 'command -v btrfs >/dev/null && btrfs subvolume list -s / 2>/dev/null | head -40'], 10_000);
  if (btrfs.code === 0) {
    for (const line of btrfs.out.trim().split('\n')) {
      const m = /path (\S+)/.exec(line)?.[1];
      if (m) out.push({ id: m, name: m.split('/').pop() ?? m, type: 'Snapshot', date: '', sizeBytes: 0, status: 'Success', source: 'btrfs' });
    }
  }
  return out;
}

/** Everything that is really a backup on this host: tool snapshots first, then /var/backups files. */
export async function realBackups(): Promise<{ tools: string[]; backups: RealBackup[] }> {
  const tools = await detectTools();
  const { servixBackups } = await import('./jobs.js');
  const [own, ts, fsSnaps, varB] = await Promise.all([servixBackups(), tools.includes('timeshift') ? timeshiftBackups() : Promise.resolve([]), fsSnapshots(), varBackups()]);
  const all = [...own, ...ts, ...fsSnaps, ...varB].sort((a, b) => Date.parse(b.date || '') - Date.parse(a.date || '') || b.sizeBytes - a.sizeBytes);
  return { tools, backups: all };
}

/** Real /proc/mdstat arrays: md0 : active raid1 sda1 sdb1 — names only, honest states. */
export async function raidArrays(): Promise<{ status: string; type: string; diskCount: number; parityCount: number; usableBytes: number; arrays: string[]; members: Map<string, 'Data' | 'Spare' | 'Failed'> }> {
  const r = await hostCmd(['cat', '/proc/mdstat'], 5000);
  return parseMdstat(r.code === 0 ? r.out : '');
}

/** /proc/mdstat → arrays and the drives in them ("sdb1[1]", "sdc1[2](S)" spare, "sdd1[3](F)" failed). Pure (tested). */
export function parseMdstat(out: string): { status: string; type: string; diskCount: number; parityCount: number; usableBytes: number; arrays: string[]; members: Map<string, 'Data' | 'Spare' | 'Failed'> } {
  const members = new Map<string, 'Data' | 'Spare' | 'Failed'>();
  if (!/^md\d/m.test(out)) return { status: 'None', type: 'None', diskCount: 0, parityCount: 0, usableBytes: 0, arrays: [], members };
  const arrays: string[] = [];
  let type = '';
  let degraded = false;
  for (const line of out.split('\n')) {
    const m = /^(md\d+)\s*:\s*(\w+)\s+(\w+)\s+(.*)$/.exec(line);
    if (m) {
      arrays.push(m[1]!);
      type = type || m[3]!;
      if (/\(F\)/.test(m[4] ?? '')) degraded = true;
      for (const d of (m[4] ?? '').matchAll(/([a-z0-9]+)\[\d+\](?:\(([SFWJR])\))?/g)) {
        // The partition's drive: sdb1 → sdb, nvme0n1p2 → nvme0n1, mmcblk0p1 → mmcblk0.
        const disk = /^(nvme\d+n\d+|mmcblk\d+|loop\d+)p\d+$/.exec(d[1]!)?.[1] ?? (/^(nvme\d+n\d+|mmcblk\d+|loop\d+)$/.test(d[1]!) ? d[1]! : d[1]!.replace(/\d+$/, ''));
        members.set(disk, d[2] === 'F' ? 'Failed' : d[2] === 'S' ? 'Spare' : members.get(disk) === 'Failed' ? 'Failed' : 'Data');
      }
    }
    // "[2/1] [U_]": an array running without one of its drives.
    if (/\[\d+\/\d+\]\s+\[[U_]*_[U_]*\]/.test(line)) degraded = true;
  }
  // "976630464 blocks super 1.2 …": each array's size in 1 KiB blocks.
  const usableBytes = [...out.matchAll(/^\s+(\d+) blocks/gm)].reduce((a, b) => a + Number(b[1]) * 1024, 0);
  return { status: degraded ? 'Degraded' : arrays.length ? 'Healthy' : 'None', type, diskCount: members.size, parityCount: /raid6/.test(type) ? 2 : /raid[45]/.test(type) ? 1 : 0, usableBytes, arrays, members };
}

/** What the host itself reports about its arrays and pools, for "Manage RAID". */
export async function raidDetails(): Promise<{ text: string; arrays: string[] }> {
  const md = parseMdstat((await hostCmd(['cat', '/proc/mdstat'], 5000)).out);
  const parts: string[] = [];
  const add = (title: string, r: { code: number | null; out: string }) => {
    if (r.code === 0 && r.out.trim()) parts.push(`# ${title}\n${r.out.trim()}`);
  };
  add('/proc/mdstat', await hostCmd(['cat', '/proc/mdstat'], 5000));
  for (const a of md.arrays) add(`mdadm --detail /dev/${a}`, await hostCmd(['mdadm', '--detail', `/dev/${a}`], 15_000));
  add('zpool status', await hostCmd(['zpool', 'status'], 15_000));
  add('btrfs filesystem show', await hostCmd(['btrfs', 'filesystem', 'show'], 15_000));
  const has = md.arrays.length > 0 || parts.length > 1;
  return {
    arrays: md.arrays,
    text: has ? parts.join('\n\n') : `This server has no software RAID array, ZFS pool or multi-device Btrfs volume.\n\n${parts.join('\n\n')}`.trim(),
  };
}

/** Cron lines that run a backup tool — the real scheduled backup jobs. */
export async function scheduledBackupJobs(): Promise<{ name: string; schedule: string; command: string }[]> {
  const r = await hostCmd(['sh', '-c', 'cat /etc/crontab /etc/cron.d/* 2>/dev/null; crontab -l 2>/dev/null'], 8000);
  const out: { name: string; schedule: string; command: string }[] = [];
  for (const line of r.out.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    if (!/\b(restic|borg|duplicity|timeshift|rsnapshot|tar\s|backup)\b/i.test(t)) continue;
    const m = /^(@\w+|\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(.*)$/.exec(t);
    if (m) out.push({ name: (m[2]!.split(/\s+/).slice(-1)[0] ?? 'backup job').slice(0, 40), schedule: m[1]!, command: m[2]!.slice(0, 120) });
  }
  return out;
}

/** The agent's own config-file backups (<file>.servix-bak) — what System Restore can bring back. */
export async function configBackups(): Promise<{ path: string; at: string; sizeBytes: number }[]> {
  const r = await hostCmd(['find', '/etc', '-maxdepth', '3', '-name', '*.servix-bak', '-type', 'f'], 10_000);
  const out: { path: string; at: string; sizeBytes: number }[] = [];
  for (const p of r.out.trim().split('\n').filter(Boolean)) {
    try {
      const s = await stat(join(host('/etc'), p.replace(/^\/etc/, '')));
      out.push({ path: p.replace(/\.servix-bak$/, ''), at: s.mtime.toISOString(), sizeBytes: s.size });
    } catch {
      /* vanished between find and stat */
    }
  }
  return out;
}

/** Verify the newest backups are readable — a real integrity test, not a mock status. */
export async function testBackups(): Promise<{ ok: boolean; message: string }> {
  const { tools, backups } = await realBackups();
  const own = await (await import('./jobs.js')).verifyNewestServixBackup();
  if (own) return own;
  if (tools.includes('restic')) {
    const r = await hostCmd(['restic', 'check'], 120_000);
    return { ok: r.code === 0, message: `restic check ${r.code === 0 ? 'passed' : `failed: ${(r.err || r.out).trim().slice(0, 200)}`}` };
  }
  if (tools.includes('borg')) {
    const r = await hostCmd(['sh', '-c', 'ls -d ~/.borg* /var/backups/borg* 2>/dev/null | head -1'], 8000);
    if (r.out.trim()) {
      const c = await hostCmd(['borg', 'check', r.out.trim().split('\n')[0]!], 120_000);
      return { ok: c.code === 0, message: `borg check ${c.code === 0 ? 'passed' : 'failed'}` };
    }
  }
  const newest = backups.find((b) => b.source === '/var/backups');
  if (newest) {
    const t = await hostCmd(['tar', '-tzf', newest.id], 60_000);
    if (t.code === 0) return { ok: true, message: `${newest.name} opens cleanly (tar -tzf passed)` };
    const gz = await hostCmd(['gzip', '-t', newest.id], 30_000);
    return { ok: gz.code === 0, message: gz.code === 0 ? `${newest.name} passes gzip integrity` : `${newest.name} is unreadable` };
  }
  return { ok: false, message: 'No backups on this server yet. Create a backup job under Scheduled Backup Jobs and run it.' };
}

export const fmtBytes = fmt;
