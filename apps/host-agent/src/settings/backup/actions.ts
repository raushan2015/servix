// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { AgentError, bad } from '../../http.js';
import { detectTools } from './real.js';
import { startHostTask } from '../tasks.js';
import type { RestorePlan } from '@servix/types';
import { deleteServixBackup, listBackupJobs, restoreServixBackup, runBackupJob, servixRestoreItems } from './jobs.js';

export async function deleteBackup(id: string, source: string): Promise<{ ok: boolean }> {
  if (!id || !source) throw bad('INVALID_INPUT', 'id and source are required');
  
  // Safe ID injection check
  if (id.includes("'") || id.includes(';')) throw bad('INVALID_INPUT', 'Invalid id format');

  if (source === 'servix') return deleteServixBackup(id);

  if (source === '/var/backups') {
    if (!/^\/var\/backups\/[a-zA-Z0-9_.-]+$/.test(id)) throw bad('INVALID_INPUT', 'Invalid /var/backups path');
    const r = await hostCmd(['rm', '-f', id], 5000);
    if (r.code !== 0) throw new AgentError(500, 'DELETE_FAILED', 'Failed to delete backup file: ' + r.err);
    return { ok: true };
  }
  
  if (source === 'timeshift') {
    // id looks like timeshift/2026-09-29_12-34-56
    const name = id.split('/')[1];
    if (!name || !/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/.test(name)) throw bad('INVALID_INPUT', 'Invalid timeshift snapshot name');
    const r = await hostCmd(['timeshift', '--delete', '--snapshot', name], 30000);
    if (r.code !== 0) throw new AgentError(500, 'DELETE_FAILED', 'Failed to delete timeshift snapshot: ' + r.err);
    return { ok: true };
  }
  
  if (source === 'btrfs') {
    if (!/^[A-Za-z0-9_@.:\/-]+$/.test(id) || id.includes('..')) throw bad('INVALID_INPUT', 'Invalid btrfs snapshot path');
    const r = await hostCmd(['btrfs', 'subvolume', 'delete', `/${id.replace(/^\/+/, '')}`], 15000);
    if (r.code !== 0) throw new AgentError(500, 'DELETE_FAILED', 'Failed to delete btrfs snapshot: ' + r.err);
    return { ok: true };
  }

  if (source === 'zfs') {
    if (!/^[A-Za-z0-9_.:\/-]+@[A-Za-z0-9_.:-]+$/.test(id)) throw bad('INVALID_INPUT', 'Invalid ZFS snapshot name');
    const r = await hostCmd(['zfs', 'destroy', id], 15000);
    if (r.code !== 0) throw new AgentError(500, 'DELETE_FAILED', 'Failed to destroy zfs snapshot: ' + r.err);
    return { ok: true };
  }
  
  throw bad('INVALID_INPUT', 'Unknown backup source');
}

const ZFS_SNAPSHOT = /^[A-Za-z0-9_.:\/-]+@[A-Za-z0-9_.:-]+$/;
const VAR_BACKUP = /^\/var\/backups\/[a-zA-Z0-9_.-]+$/;
/** Where an archive Servix did not write is unpacked: a folder of its own, never over the system. */
const RESTORED = '/var/backups/restored';
const unpackedName = (id: string) => id.split('/').pop()!.replace(/\.(tar\.gz|tgz)$/, '');

function checkRestore(id: string, source: string) {
  if (!id || !source) throw bad('INVALID_INPUT', 'id and source are required');
  if (id.includes("'") || id.includes(';')) throw bad('INVALID_INPUT', 'Invalid id format');
  if (source === 'btrfs') throw bad('UNSUPPORTED', 'A Btrfs snapshot is not put back from here: it is done by hand, at boot or by mounting the snapshot.');
  if (source === 'zfs' && !ZFS_SNAPSHOT.test(id)) throw bad('INVALID_INPUT', 'Invalid ZFS snapshot name');
  if (source === '/var/backups') {
    if (!VAR_BACKUP.test(id)) throw bad('INVALID_INPUT', 'Invalid /var/backups path');
    if (!id.endsWith('.tar.gz') && !id.endsWith('.tgz')) throw bad('UNSUPPORTED', 'Cannot automatically restore this file type from /var/backups.');
  }
}

/** What `zfs rollback -R` takes with it: every snapshot of the dataset made after this one, and the clones made of those. */
async function zfsRollbackLoses(snapshot: string): Promise<string[]> {
  const dataset = snapshot.split('@')[0]!;
  const all = (await hostCmd(['zfs', 'list', '-H', '-o', 'name', '-t', 'snapshot', '-s', 'createtxg', '-d', '1', dataset], 30_000)).out.split('\n').map((l) => l.trim()).filter(Boolean);
  const at = all.indexOf(snapshot);
  if (at < 0) throw bad('INVALID_INPUT', 'This ZFS snapshot is no longer there');
  const later = all.slice(at + 1);
  const clones: string[] = [];
  for (const s of later) {
    const c = (await hostCmd(['zfs', 'get', '-H', '-o', 'value', 'clones', s], 15_000)).out.trim();
    if (c && c !== '-') clones.push(...c.split(',').map((x) => `${x.trim()} (clone)`));
  }
  return [...later, ...clones];
}

/** Asked before a restore: what it will write over or destroy, by name. */
export async function restorePlan(id: string, source: string): Promise<RestorePlan> {
  checkRestore(id, source);
  if (source === 'servix') return { effect: 'overwrite', to: null, items: await servixRestoreItems(id) };
  if (source === 'timeshift') return { effect: 'system', to: null, items: [] };
  if (source === 'zfs') return { effect: 'rollback', to: id.split('@')[0]!, items: await zfsRollbackLoses(id) };
  if (source === '/var/backups') return { effect: 'extract', to: `${RESTORED}/${unpackedName(id)}`, items: [] };
  throw bad('INVALID_INPUT', 'Unknown backup source');
}

export async function restoreBackup(id: string, source: string) {
  checkRestore(id, source);

  if (source === 'servix') return restoreServixBackup(id);

  if (source === 'timeshift') {
    const name = id.split('/')[1];
    if (!name || !/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/.test(name)) throw bad('INVALID_INPUT', 'Invalid timeshift snapshot name');
    return startHostTask(`Restore Timeshift snapshot ${name}`, `timeshift --restore --snapshot '${name}' --skip-grub -y`, 15 * 60_000);
  }

  if (source === 'zfs') return startHostTask(`Rollback ZFS to ${id}`, `zfs rollback -R '${id}'`, 5 * 60_000);

  if (source === '/var/backups') {
    // What is in an archive Servix did not write is not known: it is unpacked beside the system, and the person moves what they need.
    const to = `${RESTORED}/${unpackedName(id)}`;
    return startHostTask(`Extract backup archive ${id.split('/').pop()}`, `{ mkdir -p '${to}' && tar -xzf '${id}' -C '${to}' && echo "Unpacked into ${to}"; } 2>&1`, 10 * 60_000);
  }

  throw bad('INVALID_INPUT', 'Unknown backup source');
}

/** "Create Snapshot": the host's snapshot tool when there is one, otherwise every active backup job — the first one's task is the one followed on the page. */
export async function createSnapshot() {
  const tools = await detectTools();
  if (tools.includes('timeshift')) return startHostTask('Create Timeshift Snapshot', `timeshift --create --comments "Manual snapshot from Servix" 2>&1`, 30 * 60_000);
  // One that is running already is not started a second time beside itself.
  const jobs = (await listBackupJobs()).filter((j) => j.active && j.lastStatus !== 'Running');
  if (!jobs.length) throw bad('UNSUPPORTED', (await listBackupJobs()).some((j) => j.active) ? 'Every active backup job is running already.' : 'There is nothing to run yet: create a backup job under Scheduled Backup Jobs (or install timeshift for system snapshots).');
  const tasks = [];
  for (const job of jobs) tasks.push(await runBackupJob(job.id));
  return tasks[0]!;
}
