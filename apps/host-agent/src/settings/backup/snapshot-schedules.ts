// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BtrfsVolume, LvmGroup, SnapshotSchedule, SnapshotSchedulesOverview, SnapshotTarget, SnapshotTargetKind, ZfsPool } from '@servix/types';
import { env } from '../../env.js';
import { hostCmdOk } from '../../host-cmd.js';
import { AgentError, bad, notFound } from '../../http.js';
import * as btrfs from './btrfs/actions.js';
import { btrfsInstalled, listVolumes } from './btrfs/overview.js';
import { slotFor, zoneNow } from './jobs.js';
import * as lvm from './lvm/actions.js';
import { listGroups, lvmInstalled } from './lvm/overview.js';
import * as zfs from './zfs/actions.js';
import { listPools, zfsInstalled } from './zfs/overview.js';

/**
 * Snapshots taken on a schedule, with the old ones of the same schedule
 * deleted. The agent keeps the clock itself (like the backup jobs), so this
 * needs no cron and no systemd timer on the server.
 */
type Stored = Omit<SnapshotSchedule, 'count'>;
const FILE = () => join(env.stateDir, 'snapshot-schedules.json');
const KINDS: SnapshotTargetKind[] = ['zfs', 'btrfs', 'lvm'];
const EVERY = ['hourly', 'daily', 'weekly', 'monthly'] as const;

let cache: Stored[] | null = null;
const lastSlot = new Map<string, string>();
const running = new Set<string>();

async function load(): Promise<Stored[]> {
  if (cache) return cache;
  try {
    cache = (JSON.parse(await readFile(FILE(), 'utf8')) as { schedules: Stored[] }).schedules ?? [];
  } catch {
    cache = [];
  }
  return cache;
}

async function save(list: Stored[]) {
  cache = list;
  await mkdir(env.stateDir, { recursive: true });
  await writeFile(`${FILE()}.tmp`, JSON.stringify({ schedules: list }, null, 2));
  await rename(`${FILE()}.tmp`, FILE());
}

interface Pools {
  zfs: ZfsPool[];
  btrfs: BtrfsVolume[];
  lvm: LvmGroup[];
}

async function pools(only?: SnapshotTargetKind): Promise<Pools> {
  const want = (k: SnapshotTargetKind) => !only || only === k;
  const [z, b, l] = await Promise.all([
    want('zfs') ? zfsInstalled().then((on) => (on ? listPools() : [])) : [],
    want('btrfs') ? btrfsInstalled().then((on) => (on ? listVolumes() : [])) : [],
    want('lvm') ? lvmInstalled().then((on) => (on ? listGroups() : [])) : [],
  ]);
  return { zfs: z, btrfs: b, lvm: l };
}

/** What can be snapshotted: every dataset, every subvolume of a mounted Btrfs volume, every logical volume. Pure (tested). */
export function snapshotTargets(p: Pools): SnapshotTarget[] {
  const out: SnapshotTarget[] = [];
  for (const pool of p.zfs) for (const d of pool.datasets) out.push({ kind: 'zfs', target: d.name, label: d.name });
  for (const v of p.btrfs) {
    if (!v.mountPoint) continue;
    const name = v.label ?? v.uuid.slice(0, 8);
    out.push({ kind: 'btrfs', target: `${v.uuid}:`, label: `${name} (whole volume)` });
    for (const s of v.subvolumes) if (!s.snapshot && !s.path.startsWith('snapshots/')) out.push({ kind: 'btrfs', target: `${v.uuid}:${s.path}`, label: `${name} › ${s.path}` });
  }
  for (const g of p.lvm) for (const v of g.volumes) if (!v.snapshotOf && v.mountPoint !== 'swap' && v.fsType !== 'swap') out.push({ kind: 'lvm', target: `${g.name}/${v.name}`, label: `${g.name}/${v.name}` });
  return out;
}

/** The name every snapshot of a schedule starts with — what tells them from snapshots taken by hand or by another schedule. Pure (tested). */
export function snapshotPrefix(s: Pick<Stored, 'kind' | 'target' | 'schedule'>): string {
  if (s.kind === 'zfs') return `${s.target}@auto-${s.schedule}-`;
  if (s.kind === 'btrfs') return `snapshots/${(s.target.split(':')[1] || 'volume').replace(/\//g, '-')}-auto-${s.schedule}-`;
  return `${s.target.split('/')[1]}-auto-${s.schedule}-`;
}

/** The snapshots a schedule has now, oldest first; null when its target is gone. Pure (tested). */
export function ownSnapshots(s: Pick<Stored, 'kind' | 'target' | 'schedule'>, p: Pools): string[] | null {
  const prefix = snapshotPrefix(s);
  if (s.kind === 'zfs') {
    const pool = p.zfs.find((x) => x.datasets.some((d) => d.name === s.target));
    return pool ? pool.snapshots.filter((x) => x.dataset === s.target && x.name.startsWith(prefix)).map((x) => x.name).sort() : null;
  }
  if (s.kind === 'btrfs') {
    const [uuid, sub] = s.target.split(':') as [string, string];
    const v = p.btrfs.find((x) => x.uuid === uuid && x.mountPoint);
    return v && (!sub || v.subvolumes.some((x) => x.path === sub)) ? v.subvolumes.filter((x) => x.path.startsWith(prefix)).map((x) => x.path).sort() : null;
  }
  const [group, volume] = s.target.split('/') as [string, string];
  const g = p.lvm.find((x) => x.name === group);
  return g?.volumes.some((x) => x.name === volume) ? g.volumes.filter((x) => x.snapshotOf === volume && x.name.startsWith(prefix)).map((x) => x.name).sort() : null;
}

/** GET /v1/backup/snapshot-schedules */
export async function snapshotSchedules(): Promise<SnapshotSchedulesOverview> {
  const [list, p] = await Promise.all([load(), pools()]);
  return { schedules: list.map((s) => ({ ...s, count: ownSnapshots(s, p)?.length ?? null })), targets: snapshotTargets(p) };
}

/** POST /v1/backup/snapshot-schedules — add a schedule, or change the one with this id. */
export async function saveSnapshotSchedule(body: Record<string, unknown>): Promise<{ id: string }> {
  const list = await load();
  const at = list.findIndex((s) => s.id === body.id);
  if (typeof body.id === 'string' && at < 0) throw notFound('Snapshot schedule');
  const old = list[at];
  const kind = KINDS.includes(body.kind as SnapshotTargetKind) ? (body.kind as SnapshotTargetKind) : null;
  if (!kind) throw bad('INVALID_INPUT', 'kind: zfs, btrfs or lvm');
  const t = snapshotTargets(await pools(kind)).find((x) => x.kind === kind && x.target === body.target);
  if (!t) throw new AgentError(404, 'NOT_FOUND', 'That dataset, subvolume or volume is not on this server (a Btrfs volume has to be mounted)');
  const schedule = EVERY.includes(body.schedule as (typeof EVERY)[number]) ? (body.schedule as Stored['schedule']) : null;
  if (!schedule) throw bad('INVALID_INPUT', 'schedule: hourly, daily, weekly or monthly');
  const time = typeof body.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(body.time) ? body.time : '00:00';
  const weekday = Number.isInteger(body.weekday) && (body.weekday as number) >= 0 && (body.weekday as number) <= 6 ? (body.weekday as number) : 0;
  const keep = Number(body.keep);
  if (!Number.isInteger(keep) || keep < 1 || keep > 1000) throw bad('INVALID_INPUT', 'keep: how many snapshots to keep, 1–1000');
  if (list.some((s) => s.id !== old?.id && s.kind === kind && s.target === t.target && s.schedule === schedule)) throw new AgentError(409, 'ALREADY_EXISTS', `${t.label} already has a ${schedule} schedule — change that one`);
  const next: Stored = { id: old?.id ?? randomUUID(), ...t, schedule, time, weekday, keep, recursive: kind === 'zfs' && body.recursive === true, active: body.active !== false, lastRunAt: old?.lastRunAt ?? null, lastStatus: old?.lastStatus ?? 'Pending', lastMessage: old?.lastMessage ?? '' };
  // From the next slot on: a 03:00 schedule saved in the afternoon must not run right away.
  const slot = slotFor(next, await zoneNow());
  if (slot) lastSlot.set(next.id, slot);
  await save(at >= 0 ? list.map((s, i) => (i === at ? next : s)) : [...list, next]);
  return { id: next.id };
}

/** Stop a schedule. The snapshots it took stay until they are deleted by hand. */
export async function deleteSnapshotSchedule(body: Record<string, unknown>): Promise<{ ok: true }> {
  const list = await load();
  if (!list.some((s) => s.id === body.id)) throw notFound('Snapshot schedule');
  await save(list.filter((s) => s.id !== body.id));
  return { ok: true };
}

export async function setSnapshotScheduleActive(body: Record<string, unknown>): Promise<{ ok: true }> {
  const list = await load();
  const s = list.find((x) => x.id === body.id);
  if (!s) throw notFound('Snapshot schedule');
  s.active = body.active === true;
  await save(list);
  return { ok: true };
}

async function remove(s: Stored, name: string) {
  if (s.kind === 'zfs') await hostCmdOk(['zfs', 'destroy', ...(s.recursive ? ['-r'] : []), name], 120_000);
  else if (s.kind === 'btrfs') await btrfs.deleteSubvolume({ uuid: s.target.split(':')[0], path: name });
  else await lvm.deleteVolume({ group: s.target.split('/')[0], volume: name });
}

async function take(s: Stored): Promise<string> {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const name = `${snapshotPrefix(s)}${stamp}`;
  const mine = ownSnapshots(s, await pools(s.kind));
  if (!mine) throw new AgentError(404, 'NOT_FOUND', `${s.label} is not on this server any more`);
  // An LVM snapshot takes room in its group as soon as it is made: the oldest goes first.
  let removed = 0;
  if (s.kind === 'lvm')
    for (const old of mine.slice(0, Math.max(0, mine.length - s.keep + 1))) {
      await remove(s, old);
      removed++;
    }
  if (s.kind === 'zfs') await zfs.createSnapshot({ dataset: s.target, name: name.split('@')[1], recursive: s.recursive });
  else if (s.kind === 'btrfs') await btrfs.snapshotSubvolume({ uuid: s.target.split(':')[0], source: s.target.split(':')[1] || undefined, path: name });
  else await lvm.snapshotVolume({ group: s.target.split('/')[0], volume: s.target.split('/')[1], name });
  if (s.kind !== 'lvm')
    for (const old of [...mine, name].slice(0, Math.max(0, mine.length + 1 - s.keep))) {
      await remove(s, old);
      removed++;
    }
  return `Took ${name.split(/[@/]/).pop()}${removed ? `, deleted ${removed} old` : ''}`;
}

/** Take the schedule's snapshot now and tidy the old ones. */
export async function runSnapshotSchedule(body: Record<string, unknown>): Promise<{ ok: true; message: string }> {
  const list = await load();
  const s = list.find((x) => x.id === body.id);
  if (!s) throw notFound('Snapshot schedule');
  if (running.has(s.id)) throw new AgentError(409, 'BUSY', 'This schedule is taking its snapshot right now');
  running.add(s.id);
  try {
    const message = await take(s);
    Object.assign(s, { lastRunAt: new Date().toISOString(), lastStatus: 'Success', lastMessage: message });
    await save(list);
    return { ok: true, message };
  } catch (e) {
    Object.assign(s, { lastRunAt: new Date().toISOString(), lastStatus: 'Failed', lastMessage: e instanceof Error ? e.message.slice(0, 300) : 'Failed' });
    await save(list);
    throw e;
  } finally {
    running.delete(s.id);
  }
}

async function tick() {
  const now = await zoneNow();
  for (const s of await load()) {
    if (!s.active) continue;
    const slot = slotFor(s, now);
    if (!slot || lastSlot.get(s.id) === slot) continue;
    lastSlot.set(s.id, slot);
    await runSnapshotSchedule({ id: s.id }).catch(() => undefined);
  }
}

/** Called once at start-up. Slots already due at that moment are skipped, not replayed. */
export function startSnapshotScheduler() {
  void (async () => {
    const now = await zoneNow();
    for (const s of await load()) {
      const slot = slotFor(s, now);
      if (slot) lastSlot.set(s.id, slot);
    }
    setInterval(() => void tick().catch(() => undefined), 30_000).unref();
  })();
}
