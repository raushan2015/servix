import type { QueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';

/** After a RAID change: the arrays, the Backup page's RAID card, and the drives on the Storage page. */
export function invalidateRaid(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: qk.backup.raid }),
    qc.invalidateQueries({ queryKey: qk.backup.overview }),
    qc.invalidateQueries({ queryKey: ['server', 'storage'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}

/** After a ZFS change: the pools, the free drives every tab offers, and the drives on the Storage page. */
export function invalidateZfs(qc: QueryClient) {
  return Promise.all([qc.invalidateQueries({ queryKey: qk.backup.zfs }), invalidateRaid(qc)]);
}

/** After a Btrfs change: the volumes, the free drives every tab offers, and the drives on the Storage page. */
export function invalidateBtrfs(qc: QueryClient) {
  return Promise.all([qc.invalidateQueries({ queryKey: qk.backup.btrfs }), invalidateRaid(qc)]);
}

/** After an LVM change: the groups, the free drives every tab offers, and the drives on the Storage page. */
export function invalidateLvm(qc: QueryClient) {
  return Promise.all([qc.invalidateQueries({ queryKey: qk.backup.lvm }), invalidateRaid(qc)]);
}

/** After a schedule changed or ran: the schedules, and the snapshots each tab lists. */
export function invalidateSnapshotSchedules(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: qk.backup.snapshotSchedules }),
    qc.invalidateQueries({ queryKey: qk.backup.zfs }),
    qc.invalidateQueries({ queryKey: qk.backup.btrfs }),
    qc.invalidateQueries({ queryKey: qk.backup.lvm }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
