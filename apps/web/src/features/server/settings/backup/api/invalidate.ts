// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** After a backup job or archive change. */
export function invalidateBackup(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    ['server', 'backup'],
    ['activity'],
  ]);
}

/** After a RAID change: the arrays, the Backup page's RAID card, and the drives on the Storage page. */
export function invalidateRaid(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    qk.backup.raid,
    qk.backup.overview,
    ['server', 'storage'],
    ['activity'],
  ]);
}

/** After a ZFS change: the pools, the free drives every tab offers, and the drives on the Storage page. */
export function invalidateZfs(qc: QueryClient, serverId = 'local') {
  return Promise.all([
    invalidateServerQueries(qc, serverId, [qk.backup.zfs]),
    invalidateRaid(qc, serverId),
  ]);
}

/** After a Btrfs change: the volumes, the free drives every tab offers, and the drives on the Storage page. */
export function invalidateBtrfs(qc: QueryClient, serverId = 'local') {
  return Promise.all([
    invalidateServerQueries(qc, serverId, [qk.backup.btrfs]),
    invalidateRaid(qc, serverId),
  ]);
}

/** After an LVM change: the groups, the free drives every tab offers, and the drives on the Storage page. */
export function invalidateLvm(qc: QueryClient, serverId = 'local') {
  return Promise.all([
    invalidateServerQueries(qc, serverId, [qk.backup.lvm]),
    invalidateRaid(qc, serverId),
  ]);
}

/** After a schedule changed or ran: the schedules, and the snapshots each tab lists. */
export function invalidateSnapshotSchedules(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    qk.backup.snapshotSchedules,
    qk.backup.zfs,
    qk.backup.btrfs,
    qk.backup.lvm,
    ['activity'],
  ]);
}
