'use client';

import type { BackupJobDef, BackupOverviewData, BtrfsOverview, LvmOverview, RaidOverview, RestorePlan, SnapshotSchedulesOverview, ZfsOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk, LIVE } from '@/lib/query-keys';

export const useBackupOverview = () =>
  useQuery({
    queryKey: qk.backup.overview,
    queryFn: () => api<BackupOverviewData>('/server/backup'),
    refetchInterval: LIVE,
  });

/** What restoring this backup will write over or destroy, asked when the person reaches for Restore. */
export const useRestorePlan = (row: { id: string; source: string } | null) =>
  useQuery({
    queryKey: [...qk.backup.overview, 'restore-plan', row?.source, row?.id],
    queryFn: () => api<RestorePlan>('/server/backup/restore/plan', { method: 'POST', body: JSON.stringify({ id: row!.id, source: row!.source }) }),
    enabled: !!row,
    staleTime: 0,
    retry: false,
  });

export const useBackupJobs = (on: boolean) => useQuery({ queryKey: [...qk.backup.overview, 'jobs'], queryFn: () => api<BackupJobDef[]>('/server/backup/jobs'), enabled: on });

/** Arrays, free drives and the server's own report; refreshed often while open so a rebuild's progress moves. */
export const useRaidOverview = (on: boolean) => useQuery({ queryKey: qk.backup.raid, queryFn: () => api<RaidOverview>('/server/backup/raid'), enabled: on, refetchInterval: 5000 });

/** ZFS pools with their drives, datasets and snapshots; refreshed often while open so a scrub's progress moves. */
export const useZfsOverview = (on: boolean) => useQuery({ queryKey: qk.backup.zfs, queryFn: () => api<ZfsOverview>('/server/backup/zfs'), enabled: on, refetchInterval: 5000 });

/** Btrfs volumes with their drives, subvolumes and snapshots. */
export const useBtrfsOverview = (on: boolean) => useQuery({ queryKey: qk.backup.btrfs, queryFn: () => api<BtrfsOverview>('/server/backup/btrfs'), enabled: on, refetchInterval: 5000 });

/** LVM volume groups with their drives and logical volumes. */
export const useLvmOverview = (on: boolean) => useQuery({ queryKey: qk.backup.lvm, queryFn: () => api<LvmOverview>('/server/backup/lvm'), enabled: on, refetchInterval: 5000 });

/** Snapshot schedules and what can be snapshotted on this server. */
export const useSnapshotSchedules = (on: boolean) => useQuery({ queryKey: qk.backup.snapshotSchedules, queryFn: () => api<SnapshotSchedulesOverview>('/server/backup/snapshot-schedules'), enabled: on, refetchInterval: 15_000 });
