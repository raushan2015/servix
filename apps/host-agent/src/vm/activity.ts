// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmActivity } from '@servix/types';
import { list } from '../fs-util.js';
import { env } from '../env.js';
import { qemuLogPath, tailFile } from './console.js';
import { listSnapshots } from './resources.js';

const STAMP = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d+[+-]\d{4}): (.*)$/;

const REASON: Record<string, string> = {
  shutdown: 'Shut down by the guest',
  destroyed: 'Powered off',
  crashed: 'Crashed',
  failed: 'Failed to start',
  migrated: 'Migrated',
  saved: 'Saved',
  'from-snapshot': 'Reverted to a snapshot',
};

/** Starts/stops from libvirt's per-VM QEMU logs plus snapshot creation, newest first. */
export async function vmActivity(limit = 20): Promise<VmActivity[]> {
  const out: VmActivity[] = [];
  const logs = (await list(`${env.hostRoot}/var/log/libvirt/qemu`)).filter((f) =>
    f.endsWith('.log'),
  );
  for (const f of logs) {
    const vm = f.replace(/\.log$/, '');
    const text = await tailFile(qemuLogPath(vm), 64 * 1024);
    for (const line of text.split('\n')) {
      const m = STAMP.exec(line);
      if (!m) continue;
      const at = new Date(
        m[1]!.replace(' ', 'T').replace(/(\d{2})(\d{2})$/, '$1:$2'),
      ).toISOString();
      if (m[2]!.startsWith('starting up'))
        out.push({
          id: `${vm}-start-${at}`,
          title: `VM ${vm} started`,
          detail: 'Started successfully',
          at,
          kind: 'start',
        });
      const stop = /shutting down, reason=(\S+)/.exec(m[2]!);
      if (stop)
        out.push({
          id: `${vm}-stop-${at}`,
          title: stop[1] === 'failed' ? `VM ${vm} failed to start` : `VM ${vm} stopped`,
          detail: REASON[stop[1]!] ?? stop[1]!,
          at,
          kind: stop[1] === 'from-snapshot' ? 'snapshot' : 'stop',
        });
    }
  }
  for (const s of await listSnapshots().catch(() => [])) {
    if (s.createdAt)
      out.push({
        id: `${s.vm}-snap-${s.name}`,
        title: `Snapshot created for ${s.vm}`,
        detail: `Snapshot: ${s.name}`,
        at: s.createdAt,
        kind: 'snapshot',
      });
  }
  // A stop followed within a minute by a start is a restart.
  out.sort((a, b) => a.at.localeCompare(b.at));
  const merged: VmActivity[] = [];
  for (const a of out) {
    const prev = merged.at(-1);
    const vm = /^VM (\S+) /.exec(a.title)?.[1];
    if (
      a.kind === 'start' &&
      prev?.kind === 'stop' &&
      prev.title === `VM ${vm} stopped` &&
      Date.parse(a.at) - Date.parse(prev.at) < 60_000
    ) {
      merged[merged.length - 1] = {
        ...a,
        id: `${a.id}-restart`,
        title: `VM ${vm} restarted`,
        detail: 'Restarted successfully',
        kind: 'restart',
      };
    } else merged.push(a);
  }
  return merged.reverse().slice(0, limit);
}
