// Author: RAUSHAN KUMAR CHAUDHARY
import type { StorageDrive, StorageFsType } from '@servix/types';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  ChevronRight,
  Database,
  Eraser,
  Gauge,
  HardDrive,
  Layers,
  Maximize2,
  PlusCircle,
  RotateCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { Skeleton } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { hasAreaAccess, hasPermission, useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { GaugeRingSvg } from '@/features/server/components/gauge-ring-svg';
import { useCurrentServer } from '@/features/servers/server-context';
import { bytes, ramGb } from '@/lib/format';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import {
  useBenchmarkDrive,
  useCheckFilesystem,
  useCreatePartition,
  useFormatStorage,
  useMountPartition,
  useRescanStorage,
  useUnmountPartition,
  useWipeDrive,
} from './api/actions/use-storage-actions';
import {
  useNetworkDrives,
  useStorageOverview,
  useSwapOverview,
} from './api/queries';

const TABS = [
  { key: 'overview', label: tk('Overview') },
  { key: 'disks', label: tk('Disks') },
  { key: 'partitions', label: tk('Partitions') },
  { key: 'mounts', label: tk('Mounts') },
  { key: 'network', label: tk('NAS / Swap') },
] as const;

type StorageTabKey = (typeof TABS)[number]['key'];

const FS_COLORS: Record<string, string> = {
  ext4: '#8b5cf6',
  btrfs: '#0ea5e9',
  xfs: '#22c55e',
  ntfs: '#10b981',
  vfat: '#f59e0b',
  exfat: '#f97316',
  swap: '#ef4444',
  unallocated: '#475569',
};

export interface StorageViewProps {
  serverId?: string;
  onOpenDrive?: (driveName: string) => void;
}

export function StorageView({ serverId: propServerId, onOpenDrive }: StorageViewProps = {}) {
  const router = useRouter();
  const { server, serverId: ctxServerId, isRemotePeer, activePeer, hasScope } = useCurrentServer();
  const serverId = propServerId ?? ctxServerId;

  const meQuery = useMe(serverId);
  const allowed = !meQuery.data || hasAreaAccess(meQuery.data, 'storage');
  const localManage = !meQuery.data || hasPermission(meQuery.data, 'server:manage');
  const canManage = isRemotePeer
    ? Boolean(activePeer?.supportsRemoteAdmin) && hasScope('storage:manage')
    : localManage;

  const overviewQuery = useStorageOverview(serverId);
  const netDrivesQuery = useNetworkDrives(serverId);
  const swapQuery = useSwapOverview(serverId);

  const rescanMutation = useRescanStorage(serverId);
  const mountMutation = useMountPartition(serverId);
  const unmountMutation = useUnmountPartition(serverId);
  const createPartitionMutation = useCreatePartition(serverId);
  const formatMutation = useFormatStorage(serverId);
  const wipeMutation = useWipeDrive(serverId);
  const checkMutation = useCheckFilesystem(serverId);
  const benchmarkMutation = useBenchmarkDrive(serverId);

  const [activeTab, setActiveTab] = useState<StorageTabKey>('overview');
  const [selectedDrive, setSelectedDrive] = useState<string | null>(null);

  // Quick action sheets
  const [formatSheetOpen, setFormatSheetOpen] = useState(false);
  const [targetDevice, setTargetDevice] = useState('');
  const [targetFs, setTargetFs] = useState<StorageFsType>('ext4');
  const [targetLabel, setTargetLabel] = useState('');

  const [mountSheetOpen, setMountSheetOpen] = useState(false);
  const [mountPointInput, setMountPointInput] = useState('/mnt/data');

  const [createPartOpen, setCreatePartOpen] = useState(false);
  const [partDisk, setPartDisk] = useState('');

  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [wipeConfirmInput, setWipeConfirmInput] = useState('');
  const [actionResultMsg, setActionResultMsg] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const drives = overviewQuery.data?.drives ?? [];
  const summary = overviewQuery.data?.summary;
  const nonSystemDrives = useMemo(
    () => (overviewQuery.data?.drives ?? []).filter((d) => !d.system),
    [overviewQuery.data?.drives],
  );
  const isSystemDevice = (devPath: string) =>
    drives.some(
      (d) => d.system && (d.path === devPath || d.partitions.some((p) => p.path === devPath)),
    );
  const wipeDiskShortName = partDisk.replace(/^\/dev\//, '');

  const fsBreakdown = useMemo(() => {
    const driveList = overviewQuery.data?.drives ?? [];
    const totals = new Map<string, number>();
    let totalBytes = 0;
    for (const d of driveList) {
      for (const p of d.partitions) {
        const fs = (p.mountedFs || p.fsType || 'other').toLowerCase();
        totals.set(fs, (totals.get(fs) ?? 0) + p.sizeBytes);
        totalBytes += p.sizeBytes;
      }
      for (const f of d.free) {
        totals.set('unallocated', (totals.get('unallocated') ?? 0) + f.sizeBytes);
        totalBytes += f.sizeBytes;
      }
    }
    const items = [...totals.entries()].map(([fs, size]) => ({
      fs,
      size,
      pct: totalBytes > 0 ? (size / totalBytes) * 100 : 0,
      color: FS_COLORS[fs] ?? colors.brand,
    }));
    return { items, totalBytes };
  }, [overviewQuery.data?.drives]);

  const handlePressDrive = (d: StorageDrive) => {
    setSelectedDrive(d.name);
    if (onOpenDrive) {
      onOpenDrive(d.name);
      return;
    }
    router.push(`/${serverId}/storage/${encodeURIComponent(d.name)}` as never);
  };

  if (!allowed) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="storage" title={t('Disk Configuration')} />
        <View style={styles.content}>
          <ErrorState
            title={t('Access restricted')}
            message={t('Your role does not allow access to Disk Configuration.')}
          />
        </View>
      </View>
    );
  }

  if (overviewQuery.isPending && !overviewQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="storage" title={t('Disk Configuration')} />
        <View style={styles.content}>
          <Skeleton height={110} />
          <Skeleton height={140} />
          <Skeleton height={160} />
        </View>
      </View>
    );
  }

  if (overviewQuery.isError && !overviewQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="storage" title={t('Disk Configuration')} />
        <View style={styles.content}>
          <ErrorState
            title={t('Could not load storage overview')}
            message={
              overviewQuery.error instanceof Error
                ? overviewQuery.error.message
                : t('Request failed')
            }
            onRetry={() => void overviewQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  const mountedPartitions = drives.flatMap((d) =>
    d.partitions.filter((p) => Boolean(p.mountPoint)).map((p) => ({ drive: d, partition: p })),
  );
  // Sum real mounted filesystem usage/free from partitions (distinct from raw disk capacity).
  const partUsedBytes = mountedPartitions.reduce(
    (acc, { partition }) => acc + (partition.usedBytes ?? 0),
    0,
  );
  const partFreeBytes = mountedPartitions.reduce(
    (acc, { partition }) => acc + (partition.freeBytes ?? 0),
    0,
  );
  const hasPartitionFsStats = mountedPartitions.some(
    ({ partition }) => partition.usedBytes != null && partition.freeBytes != null,
  );
  const fsUsedBytes = hasPartitionFsStats ? partUsedBytes : (summary?.usedBytes ?? 0);
  const fsFreeBytes = hasPartitionFsStats ? partFreeBytes : (summary?.freeBytes ?? 0);
  const fsTotalBytes = fsUsedBytes + fsFreeBytes;
  const pctDenominator = fsTotalBytes > 0 ? fsTotalBytes : (summary?.capacityBytes ?? 0);
  const usedPct =
    summary && pctDenominator > 0
      ? ((fsUsedBytes / pctDenominator) * 100).toFixed(1)
      : '0.0';
  const freePct =
    summary && pctDenominator > 0
      ? ((fsFreeBytes / pctDenominator) * 100).toFixed(1)
      : '0.0';

  return (
    <View style={styles.screen}>
      <AppHeader
        activeNav="storage"
        title={t('Disk Configuration')}
        subtitle={activePeer?.displayName ?? server.name}
        badge={
          <View style={styles.headerBadge}>
            <HardDrive size={16} color={colors.brand2} />
          </View>
        }
        rightSlot={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Rescan disks')}
            disabled={rescanMutation.isPending}
            onPress={() =>
              rescanMutation.mutate(undefined, {
                onSuccess: () =>
                  setActionFeedback({ tone: 'ok', text: t('Storage devices rescanned.') }),
                onError: (err) =>
                  setActionFeedback({
                    tone: 'error',
                    text: err instanceof Error ? err.message : t('Rescan failed.'),
                  }),
              })
            }
            style={styles.headerIconBtn}
          >
            {rescanMutation.isPending ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <RotateCw size={17} color={colors.white} />
            )}
          </Pressable>
        }
      />

      {/* Category Sub-Navigation Rail */}
      <View style={styles.tabRail}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabScroll}
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="button"
                onPress={() => setActiveTab(tab.key)}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                  {t(tab.label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => {
              void overviewQuery.refetch();
              void netDrivesQuery.refetch();
              void swapQuery.refetch();
            }}
          />
        }
      >
        <RemotePeerBanner />
        {actionFeedback ? (
          <View
            style={[
              styles.feedbackBanner,
              actionFeedback.tone === 'error' ? styles.feedbackError : styles.feedbackOk,
            ]}
          >
            <Text
              style={[
                styles.feedbackText,
                actionFeedback.tone === 'error' && styles.feedbackErrorText,
              ]}
            >
              {actionFeedback.text}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => setActionFeedback(null)}>
              <Text style={styles.feedbackDismiss}>{t('Dismiss')}</Text>
            </Pressable>
          </View>
        ) : null}
        {/* 2x2 Summary KPI Cards */}
        {summary ? (
          <View style={styles.kpiGrid}>
            <Card style={styles.kpiCard}>
              <View style={styles.kpiRow}>
                <Database size={22} color={colors.brand2} />
                <View style={styles.kpiMeta}>
                  <Text style={styles.kpiLabel}>{t('Raw Disk Total')}</Text>
                  <Text style={styles.kpiValue}>{bytes(summary.capacityBytes)}</Text>
                  {fsTotalBytes > 0 ? (
                    <Text style={styles.kpiSub}>
                      {t('{size} filesystem', { size: bytes(fsTotalBytes) })}
                    </Text>
                  ) : null}
                </View>
              </View>
            </Card>

            <Card style={styles.kpiCard}>
              <View style={styles.kpiRow}>
                <Database size={22} color={colors.blue} />
                <View style={styles.kpiMeta}>
                  <Text style={styles.kpiLabel}>{t('Filesystem Used')}</Text>
                  <Text style={styles.kpiValue}>{bytes(fsUsedBytes)}</Text>
                  <Text style={styles.kpiSub}>({usedPct}%)</Text>
                </View>
              </View>
            </Card>

            <Card style={styles.kpiCard}>
              <View style={styles.kpiRow}>
                <Database size={22} color={colors.green} />
                <View style={styles.kpiMeta}>
                  <Text style={styles.kpiLabel}>{t('Filesystem Free')}</Text>
                  <Text style={styles.kpiValue}>{bytes(fsFreeBytes)}</Text>
                  <Text style={styles.kpiSub}>({freePct}%)</Text>
                </View>
              </View>
            </Card>

            <Card style={styles.kpiCard}>
              <View style={styles.kpiRow}>
                <HardDrive size={22} color={colors.ink2} />
                <View style={styles.kpiMeta}>
                  <Text style={styles.kpiLabel}>{t('Disks / Mounts')}</Text>
                  <Text style={styles.kpiValue}>
                    {summary.totalDrives} / {mountedPartitions.length}
                  </Text>
                </View>
              </View>
            </Card>
          </View>
        ) : null}

        {/* Disk Devices List */}
        {activeTab === 'overview' || activeTab === 'disks' ? (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{t('Disk Devices')}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => rescanMutation.mutate()}
                style={styles.smallIconBtn}
              >
                <RotateCw size={15} color={colors.ink2} />
              </Pressable>
            </View>

            {drives.length === 0 ? (
              <EmptyState title={t('No storage drives detected')} />
            ) : (
              <View style={styles.drivesStack}>
                {drives.map((drive, idx) => {
                  const isHighlighted =
                    selectedDrive === drive.name || (!selectedDrive && idx === 0);
                  const healthColor =
                    drive.health === 'good'
                      ? colors.green
                      : drive.health === 'warning'
                        ? colors.amber
                        : drive.health === 'failing'
                          ? colors.red
                          : colors.muted;
                  return (
                    <Pressable
                      key={drive.path}
                      accessibilityRole="button"
                      onPress={() => handlePressDrive(drive)}
                      style={[
                        styles.driveCard,
                        isHighlighted && styles.driveCardHighlighted,
                      ]}
                    >
                      <View style={styles.driveIconWrap}>
                        <HardDrive size={24} color={colors.ink} />
                      </View>
                      <View style={styles.driveInfoCol}>
                        <Text style={styles.drivePath}>
                          {drive.path}
                          {drive.alias ? ` (${drive.alias})` : ''}
                        </Text>
                        <Text style={styles.driveModel} numberOfLines={1}>
                          {drive.model ?? drive.typeLabel}
                        </Text>
                        <Text style={styles.driveMeta}>
                          {bytes(drive.sizeBytes)} • {drive.typeLabel}
                          {drive.temperatureC != null ? ` • ${drive.temperatureC}°C` : ''}
                        </Text>
                      </View>
                      <View style={[styles.healthDot, { backgroundColor: healthColor }]} />
                      <ChevronRight size={18} color={colors.muted} />
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        {/* Partitions Distribution (Overview & Partitions Tabs) */}
        {activeTab === 'overview' || activeTab === 'partitions' ? (
          <Card style={styles.partCard}>
            <Text style={styles.cardTitle}>{t('Partitions (All Disks)')}</Text>

            <View style={styles.stackedBar}>
              {fsBreakdown.items.length === 0 ? (
                <View
                  style={[
                    styles.barSegment,
                    { flex: 1, backgroundColor: colors.lineStrong },
                  ]}
                />
              ) : (
                fsBreakdown.items.map((seg) => (
                  <View
                    key={seg.fs}
                    style={[
                      styles.barSegment,
                      {
                        flex: Math.max(seg.pct, 4),
                        backgroundColor: seg.color,
                      },
                    ]}
                  />
                ))
              )}
            </View>

            <View style={styles.legendGrid}>
              {fsBreakdown.items.map((seg) => (
                <View key={seg.fs} style={styles.legendCell}>
                  <View style={[styles.legendSquare, { backgroundColor: seg.color }]} />
                  <View>
                    <Text style={styles.legendName}>{seg.fs.toUpperCase()}</Text>
                    <Text style={styles.legendMeta}>
                      {bytes(seg.size)} ({seg.pct.toFixed(1)}%)
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            {activeTab === 'partitions' ? (
              <View style={styles.partTable}>
                {drives.flatMap((d) =>
                  d.partitions.map((p) => (
                    <ListRow
                      key={p.path}
                      title={`${p.path} (${p.mountedFs || p.fsType || 'raw'})`}
                      subtitle={`${p.mountPoint ?? t('Not mounted')} · ${bytes(p.sizeBytes)}`}
                      borderBottom
                      onPress={() => {
                        setTargetDevice(p.path);
                        setMountSheetOpen(true);
                      }}
                    />
                  )),
                )}
              </View>
            ) : null}
          </Card>
        ) : null}

        {/* Active Mounts Tab (Dedicated View) */}
        {activeTab === 'mounts' ? (
          <Card style={styles.partCard}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.cardTitle}>
                {t('Active Mounts ({count})', { count: mountedPartitions.length })}
              </Text>
              {canManage ? (
                <Button
                  label={t('Mount Partition')}
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    const unmounted = drives
                      .flatMap((d) => d.partitions)
                      .find((p) => !p.mountPoint);
                    setTargetDevice(unmounted?.path ?? nonSystemDrives[0]?.partitions[0]?.path ?? '');
                    setMountSheetOpen(true);
                  }}
                />
              ) : null}
            </View>
            {mountedPartitions.length === 0 ? (
              <EmptyState title={t('No mounted filesystems')} />
            ) : (
              <View style={styles.partTable}>
                {mountedPartitions.map(({ drive: d, partition: p }) => (
                      <ListRow
                        key={p.path}
                        title={`${p.mountPoint} (${p.path})`}
                        subtitle={`${(p.mountedFs || p.fsType || 'fs').toUpperCase()} · ${bytes(p.usedBytes ?? 0)} / ${bytes(p.sizeBytes)}${d.system ? ` · ${t('System')}` : ''}`}
                        borderBottom
                        trailing={
                          canManage && !d.system ? (
                            <Button
                              label={t('Unmount')}
                              size="sm"
                              variant="secondary"
                              loading={unmountMutation.isPending && unmountMutation.variables === p.path}
                              onPress={() =>
                                unmountMutation.mutate(p.path, {
                                  onSuccess: () =>
                                    setActionFeedback({
                                      tone: 'ok',
                                      text: t('Unmounted {device}.', { device: p.path }),
                                    }),
                                  onError: (err) =>
                                    setActionFeedback({
                                      tone: 'error',
                                      text: err instanceof Error ? err.message : t('Unmount failed.'),
                                    }),
                                })
                              }
                            />
                          ) : undefined
                        }
                      />
                ))}
              </View>
            )}
          </Card>
        ) : null}

        {/* NAS / Network Drives & Swap Tab */}
        {activeTab === 'network' ? (
          <View style={styles.sectionBlock}>
            <Card padded={false}>
              <View style={styles.cardHeaderPad}>
                <Text style={styles.cardTitle}>{t('Swap Space')}</Text>
              </View>
              <ListRow
                title={t('Swap Usage')}
                subtitle={
                  swapQuery.data
                    ? `${bytes(swapQuery.data.usedBytes)} / ${ramGb(swapQuery.data.totalBytes)} · Swappiness ${swapQuery.data.swappiness}`
                    : t('Loading swap info…')
                }
              />
            </Card>
            <Card padded={false}>
              <View style={styles.cardHeaderPad}>
                <Text style={styles.cardTitle}>{t('Network Drives (NAS / SMB / NFS)')}</Text>
              </View>
              {(netDrivesQuery.data?.drives ?? []).length === 0 ? (
                <View style={styles.cardHeaderPad}>
                  <Text style={styles.mutedText}>
                    {t('No network drives (SMB/NFS) configured on this server.')}
                  </Text>
                </View>
              ) : (
                (netDrivesQuery.data?.drives ?? []).map((nd, idx) => (
                  <ListRow
                    key={nd.mountPoint}
                    title={`${nd.source} → ${nd.mountPoint}`}
                    subtitle={`${nd.type.toUpperCase()} · ${nd.mounted ? t('Mounted') : t('Unmounted')}`}
                    borderBottom={idx < (netDrivesQuery.data?.drives.length ?? 0) - 1}
                  />
                ))
              )}
            </Card>
          </View>
        ) : null}

        {/* Quick Actions (2x4 Grid matching FF214EF9) */}
        {canManage ? (
          <Card style={styles.quickCard}>
            <Text style={styles.cardTitle}>{t('Quick Actions')}</Text>
            <View style={styles.quickGrid}>
              {[
                {
                  key: 'create-part',
                  label: t('Create Partition'),
                  disabled: false,
                  loading: createPartitionMutation.isPending,
                  icon: <PlusCircle size={20} color={colors.brand2} />,
                  onPress: () => {
                    const diskWithFree = drives.find((d) => d.free.length > 0);
                    setPartDisk(diskWithFree?.path ?? nonSystemDrives[0]?.path ?? '');
                    setCreatePartOpen(true);
                  },
                },
                {
                  key: 'format',
                  label: t('Format'),
                  disabled: nonSystemDrives.length === 0,
                  loading: formatMutation.isPending,
                  icon: <Eraser size={20} color={nonSystemDrives.length === 0 ? colors.muted : colors.brand2} />,
                  onPress: () => {
                    if (nonSystemDrives.length === 0) {
                      setActionFeedback({
                        tone: 'error',
                        text: t('No non-system disk available to format. The system disk is protected.'),
                      });
                      return;
                    }
                    setTargetDevice(nonSystemDrives[0]?.partitions[0]?.path ?? nonSystemDrives[0]?.path ?? '');
                    setFormatSheetOpen(true);
                  },
                },
                {
                  key: 'mount',
                  label: t('Mount'),
                  disabled: false,
                  loading: mountMutation.isPending,
                  icon: <Layers size={20} color={colors.ink} />,
                  onPress: () => {
                    const unmounted = drives
                      .flatMap((d) => d.partitions)
                      .find((p) => !p.mountPoint);
                    setTargetDevice(unmounted?.path ?? nonSystemDrives[0]?.partitions[0]?.path ?? '');
                    setMountSheetOpen(true);
                  },
                },
                {
                  key: 'unmount',
                  label: t('Unmount'),
                  disabled: false,
                  loading: unmountMutation.isPending,
                  icon: <Maximize2 size={20} color={colors.ink} />,
                  onPress: () => {
                    const mountedNonSystem = nonSystemDrives
                      .flatMap((d) => d.partitions)
                      .find((p) => Boolean(p.mountPoint));
                    if (!mountedNonSystem) {
                      setActionFeedback({
                        tone: 'error',
                        text: t('No non-system mounted partition available to unmount.'),
                      });
                      return;
                    }
                    unmountMutation.mutate(mountedNonSystem.path, {
                      onSuccess: () =>
                        setActionFeedback({
                          tone: 'ok',
                          text: t('Unmounted {device}.', { device: mountedNonSystem.path }),
                        }),
                      onError: (err) =>
                        setActionFeedback({
                          tone: 'error',
                          text: err instanceof Error ? err.message : t('Unmount failed.'),
                        }),
                    });
                  },
                },
                {
                  key: 'check',
                  label: t('Check Disk'),
                  disabled: false,
                  loading: checkMutation.isPending,
                  icon: <ShieldCheck size={20} color={colors.green} />,
                  onPress: () => {
                    const dev = drives[0]?.partitions[0]?.path ?? '/dev/sda1';
                    checkMutation.mutate(dev, {
                      onSuccess: (res) => {
                        const msg = res.output || t('Filesystem check passed.');
                        setActionResultMsg(msg);
                        setActionFeedback({ tone: 'ok', text: msg });
                      },
                      onError: (err) =>
                        setActionFeedback({
                          tone: 'error',
                          text: err instanceof Error ? err.message : t('Filesystem check failed.'),
                        }),
                    });
                  },
                },
                {
                  key: 'benchmark',
                  label: t('Benchmark'),
                  disabled: false,
                  loading: benchmarkMutation.isPending,
                  icon: <Gauge size={20} color={colors.purple} />,
                  onPress: () => {
                    const disk = drives[0]?.path ?? '/dev/sda';
                    benchmarkMutation.mutate(disk, {
                      onSuccess: (res) => {
                        const msg = `${res.device}: Read ${res.readMBps ?? '—'} MB/s · Write ${res.writeMBps ?? '—'} MB/s`;
                        setActionResultMsg(msg);
                        setActionFeedback({ tone: 'ok', text: msg });
                      },
                      onError: (err) =>
                        setActionFeedback({
                          tone: 'error',
                          text: err instanceof Error ? err.message : t('Benchmark failed.'),
                        }),
                    });
                  },
                },
                {
                  key: 'wipe',
                  label: t('Wipe Disk'),
                  disabled: nonSystemDrives.length === 0,
                  loading: wipeMutation.isPending,
                  icon: <Trash2 size={20} color={nonSystemDrives.length === 0 ? colors.muted : colors.red} />,
                  onPress: () => {
                    if (nonSystemDrives.length === 0) {
                      setActionFeedback({
                        tone: 'error',
                        text: t('Protected system disk cannot be wiped.'),
                      });
                      return;
                    }
                    setPartDisk(nonSystemDrives[0]!.path);
                    setWipeConfirmInput('');
                    setConfirmWipeOpen(true);
                  },
                },
                {
                  key: 'rescan',
                  label: t('Rescan Disks'),
                  disabled: false,
                  loading: rescanMutation.isPending,
                  icon: <RotateCw size={20} color={colors.brand2} />,
                  onPress: () =>
                    rescanMutation.mutate(undefined, {
                      onSuccess: () =>
                        setActionFeedback({ tone: 'ok', text: t('Storage devices rescanned.') }),
                      onError: (err) =>
                        setActionFeedback({
                          tone: 'error',
                          text: err instanceof Error ? err.message : t('Rescan failed.'),
                        }),
                    }),
                },
              ].map((act) => (
                <Pressable
                  key={act.key}
                  accessibilityRole="button"
                  disabled={act.loading}
                  onPress={act.onPress}
                  style={[styles.quickBtn, act.disabled && styles.quickBtnDisabled]}
                >
                  {act.loading ? <ActivityIndicator size="small" color={colors.brand2} /> : act.icon}
                  <Text style={styles.quickBtnText}>{act.label}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
        ) : null}
      </ScrollView>

      {/* Create Partition Sheet */}
      <Sheet
        visible={createPartOpen}
        onClose={() => setCreatePartOpen(false)}
        title={t('Create Partition')}
      >
        <View style={styles.sheetStack}>
          {!partDisk ? (
            <Text style={styles.mutedText}>
              {t('No unallocated disk space or spare non-system disk was detected on this server.')}
            </Text>
          ) : null}
          <TextField
            label={t('Target Disk')}
            placeholder={drives[0]?.path ?? '/dev/sda'}
            value={partDisk}
            onChangeText={setPartDisk}
          />
          <TextField
            label={t('Label (optional)')}
            value={targetLabel}
            onChangeText={setTargetLabel}
          />
          <Button
            label={t('Create Partition')}
            disabled={!partDisk.trim()}
            loading={createPartitionMutation.isPending}
            onPress={() => {
              createPartitionMutation.mutate(
                {
                  disk: partDisk.trim(),
                  fsType: targetFs,
                  label: targetLabel.trim() || undefined,
                },
                { onSuccess: () => setCreatePartOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Format Sheet */}
      <Sheet
        visible={formatSheetOpen}
        onClose={() => setFormatSheetOpen(false)}
        title={t('Format Partition')}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Partition or Device')}
            value={targetDevice}
            onChangeText={setTargetDevice}
          />
          <View style={styles.fsPickerRow}>
            {(['ext4', 'btrfs', 'xfs', 'exfat', 'ntfs'] as const).map((fs) => (
              <Pressable
                key={fs}
                accessibilityRole="button"
                onPress={() => setTargetFs(fs)}
                style={[styles.fsChip, targetFs === fs && styles.fsChipActive]}
              >
                <Text style={styles.fsChipText}>{fs}</Text>
              </Pressable>
            ))}
          </View>
          <TextField
            label={t('Label (optional)')}
            value={targetLabel}
            onChangeText={setTargetLabel}
          />
          <Button
            label={t('Format Now')}
            variant="danger"
            disabled={isSystemDevice(targetDevice.trim())}
            loading={formatMutation.isPending}
            onPress={() => {
              if (isSystemDevice(targetDevice.trim())) {
                setActionFeedback({
                  tone: 'error',
                  text: t('Protected system disk cannot be formatted.'),
                });
                return;
              }
              formatMutation.mutate(
                {
                  device: targetDevice.trim(),
                  fsType: targetFs,
                  label: targetLabel.trim() || undefined,
                },
                {
                  onSuccess: () => {
                    setFormatSheetOpen(false);
                    setActionFeedback({
                      tone: 'ok',
                      text: t('Formatted {device} as {fs}.', {
                        device: targetDevice.trim(),
                        fs: targetFs,
                      }),
                    });
                  },
                  onError: (err) =>
                    setActionFeedback({
                      tone: 'error',
                      text: err instanceof Error ? err.message : t('Format failed.'),
                    }),
                },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Mount Sheet */}
      <Sheet
        visible={mountSheetOpen}
        onClose={() => setMountSheetOpen(false)}
        title={t('Mount Partition')}
      >
        <View style={styles.sheetStack}>
          {!targetDevice ? (
            <Text style={styles.mutedText}>
              {t('No unmounted partition was detected automatically. Enter a partition device path to mount.')}
            </Text>
          ) : null}
          <TextField
            label={t('Device')}
            placeholder={drives[0]?.partitions[0]?.path ?? '/dev/sda1'}
            value={targetDevice}
            onChangeText={setTargetDevice}
          />
          <TextField
            label={t('Mount Point (under /mnt, /media, or /srv)')}
            value={mountPointInput}
            onChangeText={setMountPointInput}
          />
          <Button
            label={t('Mount')}
            disabled={!targetDevice.trim() || !mountPointInput.trim()}
            loading={mountMutation.isPending}
            onPress={() => {
              mountMutation.mutate(
                { device: targetDevice.trim(), mountPoint: mountPointInput.trim() },
                { onSuccess: () => setMountSheetOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Result Info Sheet */}
      <Sheet
        visible={Boolean(actionResultMsg)}
        onClose={() => setActionResultMsg(null)}
        title={t('Disk Operation Result')}
      >
        <View style={styles.sheetStack}>
          <Text style={styles.resultText}>{actionResultMsg}</Text>
          <Button label={t('Close')} onPress={() => setActionResultMsg(null)} />
        </View>
      </Sheet>

      {/* Confirm Wipe (Typed Confirmation Required + System Disk Blocked) */}
      <Sheet
        visible={confirmWipeOpen}
        onClose={() => {
          setConfirmWipeOpen(false);
          setWipeConfirmInput('');
        }}
        title={t('Wipe disk?')}
        subtitle={t('All partition tables and data on {disk} will be erased.', {
          disk: partDisk,
        })}
        footer={
          <View style={styles.wipeFooter}>
            <Button
              label={t('Cancel')}
              variant="secondary"
              onPress={() => {
                setConfirmWipeOpen(false);
                setWipeConfirmInput('');
              }}
              disabled={wipeMutation.isPending}
            />
            <Button
              label={t('Wipe Disk')}
              variant="danger"
              disabled={
                isSystemDevice(partDisk) ||
                wipeConfirmInput.trim() !== wipeDiskShortName
              }
              loading={wipeMutation.isPending}
              onPress={() => {
                if (isSystemDevice(partDisk)) return;
                wipeMutation.mutate(partDisk, {
                  onSuccess: () => {
                    setConfirmWipeOpen(false);
                    setWipeConfirmInput('');
                    setActionFeedback({
                      tone: 'ok',
                      text: t('Wiped {disk}.', { disk: partDisk }),
                    });
                  },
                  onError: (err) =>
                    setActionFeedback({
                      tone: 'error',
                      text: err instanceof Error ? err.message : t('Wipe failed.'),
                    }),
                });
              }}
            />
          </View>
        }
      >
        <TextField
          label={t('Type "{name}" to confirm', { name: wipeDiskShortName })}
          placeholder={wipeDiskShortName}
          value={wipeConfirmInput}
          onChangeText={setWipeConfirmInput}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: 32,
  },
  headerBadge: {
    width: 28,
    height: 28,
    borderRadius: radii.sm,
    backgroundColor: colors.navPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRail: {
    backgroundColor: colors.topbar,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingVertical: 8,
    paddingHorizontal: spacing.sm,
  },
  tabScroll: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tabPillActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  tabPillText: {
    color: colors.ink2,
    fontSize: 12.5,
    fontWeight: '600',
  },
  tabPillTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    padding: spacing.md,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  kpiMeta: {
    flex: 1,
  },
  kpiLabel: {
    color: colors.muted,
    fontSize: 10.5,
  },
  kpiValue: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 1,
  },
  kpiSub: {
    color: colors.ink2,
    fontSize: 10,
  },
  sectionBlock: {
    gap: spacing.xs,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  smallIconBtn: {
    width: 28,
    height: 28,
    borderRadius: radii.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drivesStack: {
    gap: 6,
  },
  driveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.panel,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.sm,
  },
  driveCardHighlighted: {
    backgroundColor: '#151233',
    borderColor: colors.purple,
  },
  driveIconWrap: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driveInfoCol: {
    flex: 1,
    gap: 1,
  },
  drivePath: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  driveModel: {
    color: colors.ink2,
    fontSize: 11,
  },
  driveMeta: {
    color: colors.muted,
    fontSize: 10,
  },
  healthDot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
  },
  partCard: {
    gap: spacing.md,
  },
  cardTitle: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  stackedBar: {
    flexDirection: 'row',
    height: 16,
    borderRadius: radii.sm,
    overflow: 'hidden',
    backgroundColor: colors.panel2,
  },
  barSegment: {
    height: '100%',
  },
  legendGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  legendCell: {
    minWidth: '42%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendSquare: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendName: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  legendMeta: {
    color: colors.muted,
    fontSize: 11,
  },
  partTable: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  quickCard: {
    gap: spacing.md,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  quickBtn: {
    width: '22.5%',
    flexGrow: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickBtnDisabled: {
    opacity: 0.45,
  },
  quickBtnText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: 'rgba(34,197,94,0.12)',
    borderColor: colors.green,
  },
  feedbackError: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderColor: colors.red,
  },
  feedbackText: {
    flex: 1,
    color: colors.ink,
    fontSize: 12,
  },
  feedbackErrorText: {
    color: colors.red,
  },
  feedbackDismiss: {
    color: colors.muted,
    fontSize: 11.5,
    fontWeight: '600',
  },
  cardHeaderPad: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  mutedText: {
    color: colors.muted,
    fontSize: 12,
  },
  wipeFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.md,
  },
  sheetStack: {
    gap: spacing.md,
  },
  fsPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  fsChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  fsChipActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  fsChipText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  resultText: {
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 12.5,
  },
});
