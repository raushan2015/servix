// Author: RAUSHAN KUMAR CHAUDHARY
import { readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ResourcePolicy } from '@servix/types';
import { backgroundUnit } from '@servix/validation';
import { persist } from './store.js';

type Limits = { 'cpu.max': string; 'memory.high': string };
type Lease = { identity: string; before: Limits; set: Limits };
const fields = ['cpu.max', 'memory.high'] as const;

export function targets(before: Limits, p: ResourcePolicy): Limits {
  const [quota, period] = before['cpu.max'].split(' ');
  const ceiling = Math.max(1000, Math.floor(Number(period) * p.backgroundCpuPct / 100));
  const high = p.backgroundMemoryMiB * 1048576;
  return {
    'cpu.max': quota === 'max' || Number(quota) > ceiling ? ceiling + ' ' + period : before['cpu.max'],
    'memory.high': before['memory.high'] === 'max' || Number(before['memory.high']) > high ? String(high) : before['memory.high'],
  };
}

// Journal before writing either controller. Never relax an existing tighter limit,
// nor restore stale values onto a restarted unit or over another administrator's edit.
export class BackgroundLimits {
  readonly held = new Map<string, Lease>();
  constructor(private readonly dir: string, private readonly root = '/sys/fs/cgroup/system.slice') {}

  async discover() {
    return (await readdir(this.root).catch(() => [] as string[])).filter(n => backgroundUnit.safeParse(n).success).sort();
  }

  async load() {
    const entries = await readdir(this.dir).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return [];
      throw e;
    });
    for (const name of entries.filter(n => backgroundUnit.safeParse(n).success)) {
      this.held.set(name, JSON.parse(await readFile(join(this.dir, name), 'utf8')) as Lease);
    }
  }

  async reconcile(unit: string, policy: ResourcePolicy | null) {
    backgroundUnit.parse(unit);
    const path = join(this.root, unit);
    const journal = join(this.dir, unit);
    const old = this.held.get(unit);
    const info = await stat(path).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return null;
      throw e;
    });
    const identity = info && (await readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim() + ':' + info.ino;
    const clear = async () => {
      await unlink(journal);
      this.held.delete(unit);
    };
    if (old && old.identity !== identity) await clear();
    if (!identity) {
      if (policy) throw Error('Background unit unavailable');
      return;
    }
    const lease = this.held.get(unit);
    if (!lease && !policy) return;
    const get = async (field: keyof Limits) => (await readFile(join(path, field), 'utf8')).trim();
    const before = { 'cpu.max': await get('cpu.max'), 'memory.high': await get('memory.high') };
    if (lease) {
      const intended = policy && targets(lease.before, policy);
      if (intended && fields.every(k => intended[k] === lease.set[k] && before[k] === intended[k])) return;
      for (const k of fields) {
        if (before[k] === lease.set[k] && before[k] !== lease.before[k]) await writeFile(join(path, k), lease.before[k]);
      }
      await clear();
      // Apply an edited budget immediately when the host is still busy.
      if (policy) await this.reconcile(unit, policy);
      return;
    }
    if (!policy) return;
    const set = targets(before, policy);
    if (fields.every(k => before[k] === set[k])) return;
    const next = { identity, before, set };
    await persist(journal, next);
    this.held.set(unit, next);
    try {
      for (const k of fields) if (set[k] !== before[k]) await writeFile(join(path, k), set[k]);
    } catch (e) {
      // If one controller rejects a write, unwind the other one. Keep the journal if rollback fails.
      await this.reconcile(unit, null);
      throw e;
    }
  }
}
