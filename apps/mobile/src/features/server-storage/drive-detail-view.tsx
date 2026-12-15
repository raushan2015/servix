// Author: RAUSHAN KUMAR CHAUDHARY
import type { StorageFsType, StoragePartition } from '@servix/types';
import React, { useState } from 'react';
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
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  Eraser,
  Gauge,
  HardDrive,
  Info,
  Layers,
  Link2,
  MoreVertical,
  PlusCircle,
  Settings,
  Thermometer,
  Trash2,
} from 'lucide-react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ErrorState } from '@/components/error-state';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { Skeleton } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { useCurrentServer } from '@/features/servers/server-context';
import { bytes } from '@/lib/format';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import {
  useBenchmarkDrive,
  useCheckFilesystem,
  useCreatePartition,
  useDeletePartition,
  useFormatStorage,
  useMountPartition,
  useSmartSelfTest,
  useUnmountPartition,
  useWipeDrive,
} from './api/actions/use-storage-actions';
import { useDriveDetail } from './api/queries';

const TABS = [
  { key: 'overview', label: tk('Overview') },
  { key: 'partitions', label: tk('Partitions') },
  { key: 'smart', label: tk('S.M.A.R.T.') },
  { key: 'advanced', label: tk('Advanced') },
] as const;

type DetailTab = (typeof TABS)[number]['key'];

const FS_COLORS: Record<string, string> = {
  ext4: '#8b5cf6',
  btrfs: '#0ea5e9',
  xfs: '#22c55e',
  ntfs: '#10b981',
  swap: '#ef4444',
  vfat: '#f59e0b',
};

export interface DriveDetailViewProps {
  serverId?: string;
  driveName: string;
}

export function DriveDetailView({ serverId: propServerId, driveName }: DriveDetailViewProps) {
  const { serverId: ctxServerId, isRemotePeer, activePeer, hasScope } = useCurrentServer();
  const serverId = propServerId ?? ctxServerId;
  const meQuery = useMe(serverId);
  const canManage = isRemotePeer
    ? Boolean(activePeer?.supportsRemoteAdmin) && hasScope('storage:manage')
    : !meQuery.data || hasPermission(meQuery.data, 'server:manage');

  const driveQuery = useDriveDetail(serverId, driveName);
  const formatMutation = useFormatStorage(serverId);
  const createPartMutation = useCreatePartition(serverId);
  const deletePartMutation = useDeletePartition(serverId);
  const mountMutation = useMountPartition(serverId);
  const unmountMutation = useUnmountPartition(serverId);
  const wipeMutation = useWipeDrive(serverId);
  const checkMutation = useCheckFilesystem(serverId);
  const benchmarkMutation = useBenchmarkDrive(serverId);
  const smartTestMutation = useSmartSelfTest(serverId);

  const [tab, setTab] = useState<DetailTab>('overview');
  const [selectedPartition, setSelectedPartition] = useState<StoragePartition | null>(null);
  const [partSheetOpen, setPartSheetOpen] = useState(false);

  const [formatOpen, setFormatOpen] = useState(false);
  const [formatTarget, setFormatTarget] = useState('');
  const [formatFs, setFormatFs] = useState<StorageFsType>('ext4');

  const [createPartOpen, setCreatePartOpen] = useState(false);
  const [mountOpen, setMountOpen] = useState(false);
  const [mountTarget, setMountTarget] = useState('');
  const [mountPoint, setMountPoint] = useState('/mnt/data');

  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [wipeConfirmInput, setWipeConfirmInput] = useState('');
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  if (driveQuery.isPending && !driveQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="storage" title={`/dev/${driveName}`} />
        <View style={styles.content}>
          <Skeleton height={150} />
          <Skeleton height={160} />
          <Skeleton height={180} />
        </View>
      </View>
    );
  }

  if (driveQuery.isError || !driveQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="storage" title={`/dev/${driveName}`} />
        <View style={styles.content}>
          <ErrorState
            title={t('Could not load drive details')}
            message={
              driveQuery.error instanceof Error
                ? driveQuery.error.message
                : t('Drive not found')
            }
            onRetry={() => void driveQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  const d = driveQuery.data;
  const smart = d.smart;

  return (
    <View style={styles.screen}>
      <AppHeader
        showBack
        activeNav="storage"
        title={d.path}
        subtitle={d.model ?? d.typeLabel}
        badge={
          <View style={styles.headerBadge}>
            <HardDrive size={16} color={colors.brand2} />
          </View>
        }
      />

      {/* Top Mode Tabs */}
      <View style={styles.topTabs}>
        {TABS.map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              onPress={() => setTab(item.key)}
              style={[styles.topTabBtn, active && styles.topTabBtnActive]}
            >
              {item.key === 'overview' ? (
                <Info size={14} color={active ? colors.white : colors.ink2} />
              ) : item.key === 'partitions' ? (
                <Database size={14} color={active ? colors.white : colors.ink2} />
              ) : item.key === 'smart' ? (
                <Activity size={14} color={active ? colors.white : colors.ink2} />
              ) : (
                <Settings size={14} color={active ? colors.white : colors.ink2} />
              )}
              <Text style={[styles.topTabText, active && styles.topTabTextActive]}>
                {t(item.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={driveQuery.isRefetching}
            onRefresh={() => void driveQuery.refetch()}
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
        {/* Drive Hero Card */}
        <Card style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.driveVisual}>
              <HardDrive size={26} color={colors.purple} />
              <Text style={styles.driveVisualTag}>{d.typeLabel}</Text>
            </View>
            <View style={styles.heroTitleCol}>
              <View style={styles.rowBetween}>
                <Text style={styles.heroPath}>{d.path}</Text>
                <View style={styles.typePill}>
                  <Text style={styles.typePillText}>{d.typeLabel}</Text>
                </View>
              </View>
              <Text style={styles.heroModel}>{d.model ?? d.typeLabel}</Text>
              <View style={styles.healthRow}>
                {(() => {
                  const smartUnavailable = !smart.available || d.health === 'unknown';
                  const dotColor =
                    d.health === 'good'
                      ? colors.green
                      : d.health === 'warning'
                        ? colors.amber
                        : smartUnavailable
                          ? colors.muted
                          : colors.red;
                  const label =
                    d.health === 'good'
                      ? t('Online / Healthy')
                      : d.health === 'warning'
                        ? t('Warning')
                        : smartUnavailable
                          ? t('SMART Unavailable')
                          : t('Check Health');
                  return (
                    <>
                      <View style={[styles.healthDot, { backgroundColor: dotColor }]} />
                      <Text style={[styles.healthLabel, { color: dotColor }]}>{label}</Text>
                    </>
                  );
                })()}
              </View>
            </View>
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaCell}>
              <Database size={14} color={colors.muted} />
              <View>
                <Text style={styles.metaLabel}>{t('Raw Capacity')}</Text>
                <Text style={styles.metaVal}>{bytes(d.sizeBytes)}</Text>
              </View>
            </View>
            <View style={styles.metaCell}>
              <Cpu size={14} color={colors.muted} />
              <View style={styles.flex1}>
                <Text style={styles.metaLabel}>{t('Model')}</Text>
                <Text style={styles.metaVal} numberOfLines={1}>
                  {d.model ?? '—'}
                </Text>
              </View>
            </View>
            <View style={styles.metaCell}>
              <Link2 size={14} color={colors.muted} />
              <View>
                <Text style={styles.metaLabel}>{t('Interface')}</Text>
                <Text style={styles.metaVal}>{d.interface}</Text>
              </View>
            </View>
            <View style={styles.metaCell}>
              <Info size={14} color={colors.muted} />
              <View style={styles.flex1}>
                <Text style={styles.metaLabel}>{t('Serial')}</Text>
                <Text style={styles.metaVal} numberOfLines={1}>
                  {d.serial ?? '—'}
                </Text>
              </View>
            </View>
          </View>
        </Card>

        {/* 5 Action Buttons Bar */}
        {canManage ? (
          <View style={styles.actionRow}>
            <Pressable
              accessibilityRole="button"
              disabled={d.system}
              onPress={() => {
                if (d.system) return;
                setFormatTarget(d.partitions[0]?.path ?? d.path);
                setFormatOpen(true);
              }}
              style={[styles.actionBtn, styles.actionBtnPrimary, d.system && { opacity: 0.4 }]}
            >
              <Eraser size={17} color={colors.white} />
              <Text style={styles.actionBtnText}>{t('Format')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setCreatePartOpen(true)}
              style={styles.actionBtn}
            >
              <PlusCircle size={17} color={colors.ink} />
              <Text style={styles.actionBtnText}>{t('Partition')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMountTarget(d.partitions[0]?.path ?? d.path);
                setMountOpen(true);
              }}
              style={styles.actionBtn}
            >
              <Layers size={17} color={colors.ink} />
              <Text style={styles.actionBtnText}>{t('Mount')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={benchmarkMutation.isPending}
              onPress={() => {
                benchmarkMutation.mutate(d.path, {
                  onSuccess: (res) => {
                    const msg = `${res.device}: Read ${res.readMBps ?? '—'} MB/s · Write ${res.writeMBps ?? '—'} MB/s`;
                    setResultMsg(msg);
                    setActionFeedback({ tone: 'ok', text: msg });
                  },
                  onError: (err) =>
                    setActionFeedback({
                      tone: 'error',
                      text: err instanceof Error ? err.message : t('Speed test failed.'),
                    }),
                });
              }}
              style={styles.actionBtn}
            >
              {benchmarkMutation.isPending ? (
                <ActivityIndicator size="small" color={colors.ink} />
              ) : (
                <Gauge size={17} color={colors.ink} />
              )}
              <Text style={styles.actionBtnText}>{t('Speed')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={d.system}
              onPress={() => {
                if (d.system) return;
                setWipeConfirmInput('');
                setConfirmWipeOpen(true);
              }}
              style={[styles.actionBtn, styles.actionBtnDanger, d.system && { opacity: 0.4 }]}
            >
              <Trash2 size={17} color={colors.red} />
              <Text style={[styles.actionBtnText, { color: colors.red }]}>{t('Wipe')}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Partition Layout Card */}
        {tab === 'overview' || tab === 'partitions' ? (
          <Card style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>{t('Partition Layout')}</Text>

            <View style={styles.stackedBar}>
              {d.partitions.length === 0 ? (
                <View style={[styles.barSeg, { flex: 1, backgroundColor: colors.lineStrong }]} />
              ) : (
                d.partitions.map((p) => {
                  const fs = (p.mountedFs || p.fsType || 'ext4').toLowerCase();
                  const color = FS_COLORS[fs] ?? colors.brand;
                  return (
                    <View
                      key={p.path}
                      style={[
                        styles.barSeg,
                        {
                          flex: Math.max(1, Math.round((p.sizeBytes / Math.max(1, d.sizeBytes)) * 100)),
                          backgroundColor: color,
                        },
                      ]}
                    />
                  );
                })
              )}
            </View>

            <View style={styles.partList}>
              {d.partitions.map((p, idx) => {
                const fs = (p.mountedFs || p.fsType || 'raw').toLowerCase();
                const color = FS_COLORS[fs] ?? colors.brand;
                const usedPct =
                  p.usedBytes != null && p.sizeBytes > 0
                    ? Math.round((p.usedBytes / p.sizeBytes) * 100)
                    : 0;
                return (
                  <Pressable
                    key={p.path}
                    accessibilityRole="button"
                    onPress={() => {
                      setSelectedPartition(p);
                      setPartSheetOpen(true);
                    }}
                    style={[
                      styles.partRow,
                      idx < d.partitions.length - 1 && styles.partRowBorder,
                    ]}
                  >
                    <Text style={styles.partIndex}>{p.number ?? idx + 1}</Text>
                    <View style={styles.partMainCol}>
                      <Text style={styles.partPath}>{p.path}</Text>
                      <View style={styles.partSubRow}>
                        <View style={[styles.fsDot, { backgroundColor: color }]} />
                        <Text style={styles.partFsText}>
                          {fs} · {p.mountPoint ?? t('unmounted')}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.partSize}>{bytes(p.sizeBytes)}</Text>
                    <View style={styles.usagePill}>
                      <View
                        style={[
                          styles.usageFill,
                          {
                            width: `${Math.min(100, usedPct)}%`,
                            backgroundColor: colors.green,
                          },
                        ]}
                      />
                      <Text style={styles.usageText}>{usedPct}%</Text>
                    </View>
                    <MoreVertical size={15} color={colors.muted} />
                  </Pressable>
                );
              })}
            </View>
          </Card>
        ) : null}

        {/* Disk Information Card (Overview) */}
        {tab === 'overview' ? (
          <Card padded={false}>
            <View style={styles.cardHeaderPad}>
              <Text style={styles.sectionTitle}>{t('Disk Information')}</Text>
            </View>
            <ListRow title={t('Device Path')} subtitle={d.path} borderBottom />
            <ListRow title={t('Device Type')} subtitle={d.typeLabel} borderBottom />
            <ListRow title={t('Interface')} subtitle={d.interface} borderBottom />
            <ListRow
              title={t('Partition Table')}
              subtitle={d.partitionTable?.toUpperCase() ?? t('None')}
              borderBottom
            />
            <ListRow
              title={t('Rotation Rate')}
              subtitle={
                smart.rotationRpm ? `${smart.rotationRpm} RPM` : t('N/A (Solid State)')
              }
              borderBottom
            />
            <ListRow
              title={t('System Disk')}
              subtitle={d.system ? t('Yes (Protected)') : t('No')}
            />
          </Card>
        ) : null}

        {/* Advanced Tab (Dedicated View: Free Space + Protection + Diagnostics) */}
        {tab === 'advanced' ? (
          <View style={styles.sheetStack}>
            <Card padded={false}>
              <View style={styles.cardHeaderPad}>
                <Text style={styles.sectionTitle}>{t('Advanced Properties')}</Text>
              </View>
              <ListRow title={t('Device Path')} subtitle={d.path} borderBottom />
              <ListRow title={t('Serial Number')} subtitle={d.serial ?? '—'} borderBottom />
              <ListRow
                title={t('Partition Table')}
                subtitle={d.partitionTable?.toUpperCase() ?? t('None')}
                borderBottom
              />
              <ListRow
                title={t('System Protection')}
                subtitle={
                  d.system
                    ? t('Protected — Format and Wipe are blocked')
                    : t('Standard data drive')
                }
                borderBottom
              />
              <ListRow
                title={t('Unallocated Regions')}
                subtitle={
                  d.free.length === 0
                    ? t('None (disk fully partitioned)')
                    : d.free.map((f) => bytes(f.sizeBytes)).join(', ')
                }
              />
            </Card>

            {canManage ? (
              <Card style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>{t('Diagnostics & Maintenance')}</Text>
                <View style={styles.diagRow}>
                  <Button
                    label={t('Run Speed Test')}
                    variant="secondary"
                    size="sm"
                    loading={benchmarkMutation.isPending}
                    onPress={() =>
                      benchmarkMutation.mutate(d.path, {
                        onSuccess: (res) => {
                          const msg = `${res.device}: Read ${res.readMBps ?? '—'} MB/s · Write ${res.writeMBps ?? '—'} MB/s`;
                          setResultMsg(msg);
                          setActionFeedback({ tone: 'ok', text: msg });
                        },
                        onError: (err) =>
                          setActionFeedback({
                            tone: 'error',
                            text: err instanceof Error ? err.message : t('Speed test failed.'),
                          }),
                      })
                    }
                  />
                  <Button
                    label={t('SMART Short Self-Test')}
                    variant="secondary"
                    size="sm"
                    loading={smartTestMutation.isPending}
                    onPress={() =>
                      smartTestMutation.mutate(
                        { disk: d.path, kind: 'short' },
                        {
                          onSuccess: () =>
                            setActionFeedback({
                              tone: 'ok',
                              text: t('SMART short self-test started on {disk}.', { disk: d.path }),
                            }),
                          onError: (err) =>
                            setActionFeedback({
                              tone: 'error',
                              text:
                                err instanceof Error ? err.message : t('SMART self-test failed.'),
                            }),
                        },
                      )
                    }
                  />
                </View>
              </Card>
            ) : null}
          </View>
        ) : null}

        {/* S.M.A.R.T. Health Card */}
        {tab === 'overview' || tab === 'smart' ? (
          <Card style={styles.sectionCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>{t('S.M.A.R.T. Health')}</Text>
              {canManage ? (
                <Button
                  label={t('Self-Test')}
                  variant="secondary"
                  size="sm"
                  loading={smartTestMutation.isPending}
                  onPress={() =>
                    smartTestMutation.mutate(
                      { disk: d.path, kind: 'short' },
                      {
                        onSuccess: () =>
                          setActionFeedback({
                            tone: 'ok',
                            text: t('SMART short self-test started on {disk}.', { disk: d.path }),
                          }),
                        onError: (err) =>
                          setActionFeedback({
                            tone: 'error',
                            text: err instanceof Error ? err.message : t('SMART self-test failed.'),
                          }),
                      },
                    )
                  }
                />
              ) : null}
            </View>

            <View style={styles.smartBanner}>
              <View style={styles.smartStatusLeft}>
                {!smart.available || smart.passed == null ? (
                  <AlertTriangle size={26} color={colors.amber} />
                ) : (
                  <CheckCircle2
                    size={28}
                    color={smart.passed === false ? colors.red : colors.green}
                  />
                )}
                <View style={styles.flex1}>
                  <Text style={styles.smartTitle}>
                    {!smart.available || smart.passed == null
                      ? t('Unavailable')
                      : smart.passed === false
                        ? t('Warning Detected')
                        : t('Healthy')}
                  </Text>
                  <Text style={styles.smartSub}>
                    {smart.reason ??
                      (!smart.available ? t('SMART data is not available') : t('No issues detected'))}
                  </Text>
                </View>
              </View>

              <View style={styles.smartTempRight}>
                <Thermometer size={20} color={colors.ink2} />
                <View>
                  <Text style={styles.metaLabel}>{t('Temperature')}</Text>
                  <Text style={styles.tempVal}>
                    {smart.temperatureC != null || d.temperatureC != null
                      ? `${smart.temperatureC ?? d.temperatureC} °C`
                      : t('No sensor')}
                  </Text>
                </View>
              </View>
            </View>

            {smart.attributes.length > 0 ? (
              <View style={styles.attrList}>
                {smart.attributes.slice(0, tab === 'smart' ? 30 : 5).map((attr) => (
                  <View key={attr.id} style={styles.attrRow}>
                    <Text style={styles.attrName} numberOfLines={1}>
                      #{attr.id} {attr.name}
                    </Text>
                    <Text style={styles.attrRaw}>{attr.raw}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </Card>
        ) : null}
      </ScrollView>

      {/* Partition Context Sheet */}
      <Sheet
        visible={partSheetOpen}
        onClose={() => setPartSheetOpen(false)}
        title={selectedPartition?.path ?? t('Partition Actions')}
      >
        {selectedPartition ? (
          <View style={styles.sheetMenu}>
            {selectedPartition.mountPoint ? (
              <ListRow
                title={t('Unmount ({mount})', { mount: selectedPartition.mountPoint })}
                borderBottom
                onPress={() => {
                  setPartSheetOpen(false);
                  unmountMutation.mutate(selectedPartition.path);
                }}
              />
            ) : (
              <ListRow
                title={t('Mount Partition')}
                borderBottom
                onPress={() => {
                  setPartSheetOpen(false);
                  setMountTarget(selectedPartition.path);
                  setMountOpen(true);
                }}
              />
            )}
            <ListRow
              title={t('Check Filesystem')}
              borderBottom
              onPress={() => {
                setPartSheetOpen(false);
                checkMutation.mutate(selectedPartition.path, {
                  onSuccess: (res) => setResultMsg(res.output || t('Check completed.')),
                });
              }}
            />
            {!selectedPartition.system ? (
              <>
                <ListRow
                  title={t('Format Partition')}
                  borderBottom
                  onPress={() => {
                    setPartSheetOpen(false);
                    setFormatTarget(selectedPartition.path);
                    setFormatOpen(true);
                  }}
                />
                <ListRow
                  title={t('Delete Partition')}
                  onPress={() => {
                    setPartSheetOpen(false);
                    deletePartMutation.mutate(selectedPartition.path);
                  }}
                />
              </>
            ) : null}
          </View>
        ) : null}
      </Sheet>

      {/* Format Sheet */}
      <Sheet
        visible={formatOpen}
        onClose={() => setFormatOpen(false)}
        title={t('Format {target}', { target: formatTarget })}
      >
        <View style={styles.sheetStack}>
          <View style={styles.fsRow}>
            {(['ext4', 'btrfs', 'xfs', 'exfat', 'ntfs'] as const).map((fs) => (
              <Pressable
                key={fs}
                accessibilityRole="button"
                onPress={() => setFormatFs(fs)}
                style={[styles.fsChip, formatFs === fs && styles.fsChipActive]}
              >
                <Text style={styles.fsChipText}>{fs}</Text>
              </Pressable>
            ))}
          </View>
          <Button
            label={t('Format')}
            variant="danger"
            loading={formatMutation.isPending}
            onPress={() => {
              formatMutation.mutate(
                { device: formatTarget, fsType: formatFs },
                { onSuccess: () => setFormatOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Create Partition Sheet */}
      <Sheet
        visible={createPartOpen}
        onClose={() => setCreatePartOpen(false)}
        title={t('Create Partition on {disk}', { disk: d.path })}
      >
        <View style={styles.sheetStack}>
          <View style={styles.fsRow}>
            {(['ext4', 'btrfs', 'xfs'] as const).map((fs) => (
              <Pressable
                key={fs}
                accessibilityRole="button"
                onPress={() => setFormatFs(fs)}
                style={[styles.fsChip, formatFs === fs && styles.fsChipActive]}
              >
                <Text style={styles.fsChipText}>{fs}</Text>
              </Pressable>
            ))}
          </View>
          <Button
            label={t('Create Partition')}
            loading={createPartMutation.isPending}
            onPress={() => {
              createPartMutation.mutate(
                { disk: d.path, fsType: formatFs },
                { onSuccess: () => setCreatePartOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Mount Sheet */}
      <Sheet
        visible={mountOpen}
        onClose={() => setMountOpen(false)}
        title={t('Mount {target}', { target: mountTarget })}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Mount Point')}
            value={mountPoint}
            onChangeText={setMountPoint}
          />
          <Button
            label={t('Mount')}
            loading={mountMutation.isPending}
            onPress={() => {
              mountMutation.mutate(
                { device: mountTarget, mountPoint: mountPoint.trim() },
                { onSuccess: () => setMountOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Result Sheet */}
      <Sheet
        visible={Boolean(resultMsg)}
        onClose={() => setResultMsg(null)}
        title={t('Operation Result')}
      >
        <View style={styles.sheetStack}>
          <Text style={styles.resultText}>{resultMsg}</Text>
          <Button label={t('Close')} onPress={() => setResultMsg(null)} />
        </View>
      </Sheet>

      {/* Wipe Confirm (Typed Confirmation Required + System Disk Blocked) */}
      <Sheet
        visible={confirmWipeOpen}
        onClose={() => {
          setConfirmWipeOpen(false);
          setWipeConfirmInput('');
        }}
        title={t('Wipe {disk}?', { disk: d.path })}
        subtitle={t('All partitions and signatures on {disk} will be permanently destroyed.', {
          disk: d.path,
        })}
        footer={
          <View style={styles.diagRow}>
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
              label={t('Wipe')}
              variant="danger"
              disabled={d.system || wipeConfirmInput.trim() !== d.name}
              loading={wipeMutation.isPending}
              onPress={() => {
                if (d.system) return;
                wipeMutation.mutate(d.path, {
                  onSuccess: () => {
                    setConfirmWipeOpen(false);
                    setWipeConfirmInput('');
                    setActionFeedback({ tone: 'ok', text: t('Wiped {disk}.', { disk: d.path }) });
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
          label={t('Type "{name}" to confirm', { name: d.name })}
          placeholder={d.name}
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
  topTabs: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.topbar,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: spacing.xs,
  },
  topTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  topTabBtnActive: {
    backgroundColor: '#1b153e',
    borderColor: colors.purple,
  },
  topTabText: {
    color: colors.ink2,
    fontSize: 11,
    fontWeight: '600',
  },
  topTabTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  heroCard: {
    gap: spacing.md,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  driveVisual: {
    width: 66,
    height: 56,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  driveVisualTag: {
    color: colors.purple,
    fontSize: 9,
    fontWeight: '800',
  },
  heroTitleCol: {
    flex: 1,
    gap: 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroPath: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '800',
  },
  typePill: {
    backgroundColor: '#2d1c63',
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  typePillText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
  heroModel: {
    color: colors.ink2,
    fontSize: 13,
  },
  healthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  healthDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
  },
  healthLabel: {
    color: colors.green,
    fontSize: 12.5,
    fontWeight: '600',
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  metaCell: {
    width: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flex1: {
    flex: 1,
  },
  metaLabel: {
    color: colors.muted,
    fontSize: 11,
  },
  metaVal: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionBtnPrimary: {
    backgroundColor: '#1e1645',
    borderColor: colors.purple,
  },
  actionBtnDanger: {
    backgroundColor: '#290f19',
    borderColor: colors.red,
  },
  actionBtnText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '600',
  },
  sectionCard: {
    gap: spacing.md,
  },
  cardHeaderPad: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  sectionTitle: {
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
  barSeg: {
    height: '100%',
  },
  partList: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    gap: 8,
  },
  partRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  partIndex: {
    color: colors.muted,
    fontSize: 12,
    width: 14,
  },
  partMainCol: {
    flex: 1,
    gap: 2,
  },
  partPath: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  partSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  fsDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  partFsText: {
    color: colors.ink2,
    fontSize: 11,
  },
  partSize: {
    color: colors.ink2,
    fontSize: 12,
    fontWeight: '600',
  },
  usagePill: {
    width: 48,
    height: 20,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  usageFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    opacity: 0.45,
  },
  usageText: {
    color: colors.white,
    fontSize: 10.5,
    fontWeight: '700',
  },
  smartBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.panel2,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  smartStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  smartTitle: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  smartSub: {
    color: colors.muted,
    fontSize: 11.5,
  },
  smartTempRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tempVal: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  attrList: {
    gap: 6,
  },
  attrRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  attrName: {
    flex: 1,
    color: colors.ink2,
    fontSize: 12,
  },
  attrRaw: {
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 12,
  },
  sheetMenu: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
    overflow: 'hidden',
  },
  sheetStack: {
    gap: spacing.md,
  },
  fsRow: {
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
  diagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
});
