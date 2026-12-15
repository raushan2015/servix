// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BackupJobDef, BackupOverviewData, BtrfsOverview, LvmOverview, RaidOverview, RestorePlan, SnapshotSchedulesOverview, ZfsOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk, LIVE } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useBackupOverview = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.backup.overview),
    queryFn: () => api<BackupOverviewData>('/server/backup'),
    refetchInterval: LIVE,
    enabled: !!activeId,
  });
};

/** What restoring this backup will write over or destroy, asked when the person reaches for Restore. */
export const useRestorePlan = (row: { id: string; source: string } | null) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key([...qk.backup.overview, 'restore-plan', row?.source, row?.id]),
    queryFn: () => api<RestorePlan>('/server/backup/restore/plan', { method: 'POST', body: JSON.stringify({ id: row!.id, source: row!.source }) }),
    enabled: !!activeId && !!row,
    staleTime: 0,
    retry: false,
  });
};

export const useBackupJobs = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key([...qk.backup.overview, 'jobs']),
    queryFn: () => api<BackupJobDef[]>('/server/backup/jobs'),
    enabled: !!activeId && on,
  });
};

/** Arrays, free drives and the server's own report; refreshed often while open so a rebuild's progress moves. */
export const useRaidOverview = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.backup.raid),
    queryFn: () => api<RaidOverview>('/server/backup/raid'),
    enabled: !!activeId && on,
    refetchInterval: 5000,
  });
};

/** ZFS pools with their drives, datasets and snapshots; refreshed often while open so a scrub's progress moves. */
export const useZfsOverview = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.backup.zfs),
    queryFn: () => api<ZfsOverview>('/server/backup/zfs'),
    enabled: !!activeId && on,
    refetchInterval: 5000,
  });
};

/** Btrfs volumes with their drives, subvolumes and snapshots. */
export const useBtrfsOverview = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.backup.btrfs),
    queryFn: () => api<BtrfsOverview>('/server/backup/btrfs'),
    enabled: !!activeId && on,
    refetchInterval: 5000,
  });
};

/** LVM volume groups with their drives and logical volumes. */
export const useLvmOverview = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.backup.lvm),
    queryFn: () => api<LvmOverview>('/server/backup/lvm'),
    enabled: !!activeId && on,
    refetchInterval: 5000,
  });
};

/** Snapshot schedules and what can be snapshotted on this server. */
export const useSnapshotSchedules = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.backup.snapshotSchedules),
    queryFn: () => api<SnapshotSchedulesOverview>('/server/backup/snapshot-schedules'),
    enabled: !!activeId && on,
    refetchInterval: 15_000,
  });
};
