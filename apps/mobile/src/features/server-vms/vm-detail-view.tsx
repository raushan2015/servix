// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Camera,
  Copy,
  FileText,
  HardDrive,
  Maximize2,
  Monitor,
  Network,
  Plus,
  Power,
  Trash2,
} from 'lucide-react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ErrorState } from '@/components/error-state';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { Skeleton } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { useCurrentServer } from '@/features/servers/server-context';
import { bytes, dateTime } from '@/lib/format';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import {
  useAddVmDisk,
  useAddVmNic,
  useCloneVm,
  useCreateVmSnapshot,
  useDeleteVm,
  useDeleteVmSnapshot,
  useForceOffVm,
  useResizeVmDisk,
  useRevertVmSnapshot,
  useVmAction,
} from './api/actions/use-vm-actions';
import {
  useVmDetail,
  useVmLogs,
  useVmSnapshots,
} from './api/queries';

const TABS = [
  { key: 'overview', label: tk('Overview') },
  { key: 'hardware', label: tk('Hardware') },
  { key: 'storage', label: tk('Storage') },
  { key: 'network', label: tk('Network') },
  { key: 'snapshots', label: tk('Snapshots') },
  { key: 'logs', label: tk('Logs') },
] as const;

type DetailTab = (typeof TABS)[number]['key'];

export interface VmDetailViewProps {
  serverId?: string;
  vmName: string;
  onDeleted?: () => void;
}

export function VmDetailView({
  serverId: propServerId,
  vmName,
  onDeleted,
}: VmDetailViewProps) {
  const { serverId: ctxServerId, isRemotePeer, activePeer, hasScope } = useCurrentServer();
  const serverId = propServerId ?? ctxServerId;

  const meQuery = useMe(serverId);
  const canOperate = isRemotePeer
    ? Boolean(activePeer?.supportsRemoteAdmin) && hasScope('vms:manage')
    : !meQuery.data || hasPermission(meQuery.data, 'server:operate');
  const canManage = isRemotePeer
    ? Boolean(activePeer?.supportsRemoteAdmin) && hasScope('vms:manage')
    : !meQuery.data || hasPermission(meQuery.data, 'server:manage');

  const vmQuery = useVmDetail(serverId, vmName);
  const snapshotsQuery = useVmSnapshots(serverId, vmName);
  const logsQuery = useVmLogs(serverId, vmName, 200);

  const actionMutation = useVmAction(serverId);
  const forceOffMutation = useForceOffVm(serverId);
  const deleteMutation = useDeleteVm(serverId);
  const cloneMutation = useCloneVm(serverId);
  const createSnapMutation = useCreateVmSnapshot(serverId);
  const revertSnapMutation = useRevertVmSnapshot(serverId);
  const deleteSnapMutation = useDeleteVmSnapshot(serverId);
  const addDiskMutation = useAddVmDisk(serverId);
  const resizeDiskMutation = useResizeVmDisk(serverId);
  const addNicMutation = useAddVmNic(serverId);

  const [tab, setTab] = useState<DetailTab>('overview');
  const [addDiskOpen, setAddDiskOpen] = useState(false);
  const [newDiskGb, setNewDiskGb] = useState('20');
  const [resizeOpen, setResizeOpen] = useState(false);
  const [resizeTarget, setResizeTarget] = useState('vda');
  const [resizeGb, setResizeGb] = useState('100');
  const [addNicOpen, setAddNicOpen] = useState(false);
  const [nicSource, setNicSource] = useState('default');
  const [snapOpen, setSnapOpen] = useState(false);
  const [snapName, setSnapName] = useState('snap-1');
  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneName, setCloneName] = useState(`${vmName}-clone`);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (vmQuery.isPending && !vmQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="vms" title={vmName} />
        <View style={styles.content}>
          <Skeleton height={110} />
          <Skeleton height={130} />
          <Skeleton height={150} />
        </View>
      </View>
    );
  }

  if (vmQuery.isError || !vmQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="vms" title={vmName} />
        <View style={styles.content}>
          <ErrorState
            title={t('Could not load virtual machine')}
            message={
              vmQuery.error instanceof Error
                ? vmQuery.error.message
                : t('VM not found')
            }
            onRetry={() => void vmQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  const vm = vmQuery.data;
  const isRunning = vm.state === 'running';
  const isPaused = vm.state === 'paused' || vm.state === 'suspended';

  return (
    <View style={styles.screen}>
      <AppHeader
        showBack
        activeNav="vms"
        title={vm.name}
        subtitle={isRunning ? t('Running') : vm.state}
        badge={
          <View style={styles.headerBadge}>
            <Monitor size={14} color={colors.cyan} />
          </View>
        }
      />

      {/* Top Mode Tabs */}
      <View style={styles.topTabsBar}>
        {TABS.map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              onPress={() => setTab(item.key)}
              style={[styles.topTabBtn, active && styles.topTabBtnActive]}
            >
              <Text style={[styles.topTabText, active && styles.topTabTextActive]}>
                {t(item.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={vmQuery.isRefetching}
            onRefresh={() => {
              void vmQuery.refetch();
              void snapshotsQuery.refetch();
              void logsQuery.refetch();
            }}
          />
        }
      >
        <RemotePeerBanner />
        {/* Hero Card */}
        <Card style={styles.card}>
          <View style={styles.heroTop}>
            <View style={styles.osIconBox}>
              <Monitor size={18} color={colors.cyan} />
            </View>
            <View style={styles.heroInfo}>
              <Text style={styles.vmTitle}>{vm.name}</Text>
              <Text style={styles.vmSub}>
                {vm.os ?? vm.description ?? vm.osFamily}
                {vm.ip ? ` · ${vm.ip}` : ''}
              </Text>
              <View style={styles.stateRow}>
                <View
                  style={[
                    styles.stateDot,
                    { backgroundColor: isRunning ? colors.green : colors.muted },
                  ]}
                />
                <Text
                  style={[
                    styles.stateLabel,
                    { color: isRunning ? colors.green : colors.muted },
                  ]}
                >
                  {isRunning ? t('Running') : vm.state}
                </Text>
              </View>
            </View>
          </View>

          {canOperate ? (
            <View style={styles.actionsRow}>
              <Button
                label={t('Start')}
                size="sm"
                disabled={isRunning || actionMutation.isPending}
                onPress={() =>
                  actionMutation.mutate({ name: vm.name, action: 'start' })
                }
              />
              <Button
                label={t('Stop')}
                size="sm"
                variant="danger"
                disabled={!isRunning || actionMutation.isPending}
                onPress={() =>
                  actionMutation.mutate({ name: vm.name, action: 'shutdown' })
                }
              />
              <Button
                label={t('Restart')}
                size="sm"
                variant="secondary"
                disabled={!isRunning || actionMutation.isPending}
                onPress={() =>
                  actionMutation.mutate({ name: vm.name, action: 'reboot' })
                }
              />
              <Button
                label={isPaused ? t('Resume') : t('Suspend')}
                size="sm"
                variant="secondary"
                disabled={(!isRunning && !isPaused) || actionMutation.isPending}
                onPress={() =>
                  actionMutation.mutate({
                    name: vm.name,
                    action: isPaused ? 'resume' : 'suspend',
                  })
                }
              />
            </View>
          ) : null}
        </Card>

        {/* Resource Allocation Card */}
        {tab === 'overview' || tab === 'hardware' ? (
          <Card padded={false}>
            <View style={styles.cardHeaderPad}>
              <Text style={styles.sectionTitle}>{t('Resource Allocation')}</Text>
            </View>
            <ListRow
              title={t('vCPU')}
              subtitle={`${vm.vcpus} vCPU${vm.cpuPct != null ? ` (${vm.cpuPct.toFixed(1)}%)` : ''}`}
              borderBottom
            />
            <ListRow
              title={t('Memory')}
              subtitle={`${bytes(vm.memMax)}${vm.memUsed != null ? ` (${bytes(vm.memUsed)} used)` : ''}`}
              borderBottom
            />
            <ListRow
              title={t('Disk (Total)')}
              subtitle={vm.diskCapacity ? bytes(vm.diskCapacity) : '—'}
              borderBottom
            />
            <ListRow
              title={t('Autostart at Boot')}
              subtitle={vm.autostart ? t('Enabled') : t('Disabled')}
            />
          </Card>
        ) : null}

        {/* Storage Devices Card */}
        {tab === 'overview' || tab === 'storage' ? (
          <Card padded={false}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.sectionTitle}>
                {t('Storage Devices ({count})', { count: vm.disks.length })}
              </Text>
              {canManage ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAddDiskOpen(true)}
                  style={styles.addBtn}
                >
                  <Plus size={12} color={colors.white} />
                  <Text style={styles.addBtnText}>{t('Add Disk')}</Text>
                </Pressable>
              ) : null}
            </View>
            {vm.disks.map((d, idx) => (
              <ListRow
                key={d.target}
                title={`${d.target} — ${d.capacity ? bytes(d.capacity) : 'Disk'} (${d.bus})`}
                subtitle={d.source}
                borderBottom={idx < vm.disks.length - 1}
                trailing={
                  idx === 0 ? (
                    <View style={styles.primaryTag}>
                      <Text style={styles.primaryTagText}>{t('Primary (OS)')}</Text>
                    </View>
                  ) : null
                }
                onPress={() => {
                  setResizeTarget(d.target);
                  setResizeOpen(true);
                }}
              />
            ))}
          </Card>
        ) : null}

        {/* Network Interfaces Card */}
        {tab === 'overview' || tab === 'network' ? (
          <Card padded={false}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.sectionTitle}>
                {t('Network Interfaces ({count})', { count: vm.nics.length })}
              </Text>
              {canManage ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAddNicOpen(true)}
                  style={styles.addBtn}
                >
                  <Plus size={12} color={colors.white} />
                  <Text style={styles.addBtnText}>{t('Add NIC')}</Text>
                </Pressable>
              ) : null}
            </View>
            {vm.nics.map((nic, idx) => (
              <ListRow
                key={nic.mac}
                title={`${nic.kind} (${nic.source})`}
                subtitle={`MAC: ${nic.mac} · ${nic.model}`}
                borderBottom={idx < vm.nics.length - 1}
              />
            ))}
          </Card>
        ) : null}

        {/* Snapshots Tab */}
        {tab === 'snapshots' ? (
          <Card padded={false}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.sectionTitle}>{t('Snapshots')}</Text>
              {canManage ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSnapOpen(true)}
                  style={styles.addBtn}
                >
                  <Plus size={12} color={colors.white} />
                  <Text style={styles.addBtnText}>{t('Take Snapshot')}</Text>
                </Pressable>
              ) : null}
            </View>
            {(snapshotsQuery.data ?? []).length === 0 ? (
              <View style={styles.emptyPad}>
                <Text style={styles.mutedText}>{t('No snapshots for this VM.')}</Text>
              </View>
            ) : (
              (snapshotsQuery.data ?? []).map((snap, idx) => (
                <ListRow
                  key={snap.name}
                  title={snap.name}
                  subtitle={`${snap.state}${snap.createdAt ? ` · ${dateTime(snap.createdAt)}` : ''}`}
                  borderBottom={idx < (snapshotsQuery.data?.length ?? 0) - 1}
                  onPress={() =>
                    revertSnapMutation.mutate({
                      name: vm.name,
                      snapshot: snap.name,
                    })
                  }
                  trailing={
                    canManage ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          deleteSnapMutation.mutate({
                            name: vm.name,
                            snapshot: snap.name,
                          })
                        }
                      >
                        <Trash2 size={14} color={colors.red} />
                      </Pressable>
                    ) : null
                  }
                />
              ))
            )}
          </Card>
        ) : null}

        {/* Logs Tab */}
        {tab === 'logs' ? (
          <Card style={styles.logsCard}>
            <ScrollView horizontal nestedScrollEnabled>
              <Text style={styles.logsText}>
                {logsQuery.data?.logs?.trim() || t('No QEMU log output.')}
              </Text>
            </ScrollView>
          </Card>
        ) : null}

        {/* Management 2x4 Grid (matching Screen 4 of C12AB0F4) */}
        {canManage ? (
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>{t('Management')}</Text>
            <View style={styles.mgmtGrid}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setSnapOpen(true)}
                style={styles.mgmtBtn}
              >
                <Camera size={15} color={colors.ink} />
                <Text style={styles.mgmtText}>{t('Snapshots')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setCloneOpen(true)}
                style={styles.mgmtBtn}
              >
                <Copy size={15} color={colors.ink} />
                <Text style={styles.mgmtText}>{t('Clone')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setAddDiskOpen(true)}
                style={styles.mgmtBtn}
              >
                <HardDrive size={15} color={colors.ink} />
                <Text style={styles.mgmtText}>{t('Add Disk')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setResizeTarget(vm.disks[0]?.target ?? 'vda');
                  setResizeOpen(true);
                }}
                style={styles.mgmtBtn}
              >
                <Maximize2 size={15} color={colors.ink} />
                <Text style={styles.mgmtText}>{t('Resize')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setAddNicOpen(true)}
                style={styles.mgmtBtn}
              >
                <Network size={15} color={colors.ink} />
                <Text style={styles.mgmtText}>{t('Add NIC')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => forceOffMutation.mutate(vm.name)}
                style={styles.mgmtBtn}
              >
                <Power size={15} color={colors.amber} />
                <Text style={styles.mgmtText}>{t('Force Off')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setTab('logs')}
                style={styles.mgmtBtn}
              >
                <FileText size={15} color={colors.ink} />
                <Text style={styles.mgmtText}>{t('Logs')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setConfirmDelete(true)}
                style={[styles.mgmtBtn, styles.mgmtBtnDanger]}
              >
                <Trash2 size={15} color={colors.red} />
                <Text style={[styles.mgmtText, { color: colors.red }]}>
                  {t('Delete')}
                </Text>
              </Pressable>
            </View>
          </Card>
        ) : null}
      </ScrollView>

      {/* Add Disk Sheet */}
      <Sheet
        visible={addDiskOpen}
        onClose={() => setAddDiskOpen(false)}
        title={t('Add Disk to {name}', { name: vm.name })}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Size (GB)')}
            value={newDiskGb}
            onChangeText={setNewDiskGb}
            keyboardType="numeric"
          />
          <Button
            label={t('Add Disk')}
            size="sm"
            loading={addDiskMutation.isPending}
            onPress={() => {
              addDiskMutation.mutate(
                { name: vm.name, sizeGb: Math.max(1, Number(newDiskGb) || 20) },
                { onSuccess: () => setAddDiskOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Resize Disk Sheet */}
      <Sheet
        visible={resizeOpen}
        onClose={() => setResizeOpen(false)}
        title={t('Resize Disk ({target})', { target: resizeTarget })}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('New Capacity (GB)')}
            value={resizeGb}
            onChangeText={setResizeGb}
            keyboardType="numeric"
          />
          <Button
            label={t('Resize Disk')}
            size="sm"
            loading={resizeDiskMutation.isPending}
            onPress={() => {
              resizeDiskMutation.mutate(
                {
                  name: vm.name,
                  target: resizeTarget,
                  sizeGb: Math.max(10, Number(resizeGb) || 100),
                },
                { onSuccess: () => setResizeOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Add NIC Sheet */}
      <Sheet
        visible={addNicOpen}
        onClose={() => setAddNicOpen(false)}
        title={t('Add Network Interface')}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Network Source')}
            value={nicSource}
            onChangeText={setNicSource}
          />
          <Button
            label={t('Add NIC')}
            size="sm"
            loading={addNicMutation.isPending}
            onPress={() => {
              addNicMutation.mutate(
                { name: vm.name, kind: 'network', source: nicSource.trim() },
                { onSuccess: () => setAddNicOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Snapshot Sheet */}
      <Sheet
        visible={snapOpen}
        onClose={() => setSnapOpen(false)}
        title={t('Take Snapshot')}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Snapshot Name')}
            value={snapName}
            onChangeText={setSnapName}
          />
          <Button
            label={t('Create Snapshot')}
            size="sm"
            loading={createSnapMutation.isPending}
            onPress={() => {
              createSnapMutation.mutate(
                { name: vm.name, snapshot: snapName.trim() || 'snap-1' },
                { onSuccess: () => setSnapOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Clone Sheet */}
      <Sheet
        visible={cloneOpen}
        onClose={() => setCloneOpen(false)}
        title={t('Clone {name}', { name: vm.name })}
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('New VM Name')}
            value={cloneName}
            onChangeText={setCloneName}
          />
          <Button
            label={t('Clone')}
            size="sm"
            loading={cloneMutation.isPending}
            onPress={() => {
              cloneMutation.mutate(
                { name: vm.name, newName: cloneName.trim() },
                { onSuccess: () => setCloneOpen(false) },
              );
            }}
          />
        </View>
      </Sheet>

      {/* Delete Confirm */}
      <ConfirmSheet
        visible={confirmDelete}
        title={t('Delete {name}?', { name: vm.name })}
        message={t('The virtual machine and its virtual disks will be removed.')}
        confirmLabel={t('Delete')}
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          deleteMutation.mutate(
            { name: vm.name, removeStorage: true },
            {
              onSuccess: () => {
                setConfirmDelete(false);
                onDeleted?.();
              },
            },
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    padding: spacing.sm,
    gap: spacing.sm,
    paddingBottom: 28,
  },
  headerBadge: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    backgroundColor: '#09222c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTabsBar: {
    flexDirection: 'row',
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    backgroundColor: colors.topbar,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 4,
  },
  topTabBtn: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: radii.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  topTabBtnActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  topTabText: {
    color: colors.ink2,
    fontSize: 9.5,
    fontWeight: '600',
  },
  topTabTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  card: {
    gap: spacing.sm,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  osIconBox: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: '#09222c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfo: {
    flex: 1,
    gap: 1,
  },
  vmTitle: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  vmSub: {
    color: colors.ink2,
    fontSize: 10.5,
  },
  stateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  stateDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
  },
  stateLabel: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  cardHeaderPad: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: 4,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: 4,
  },
  sectionTitle: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.purpleDeep,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  addBtnText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '700',
  },
  primaryTag: {
    backgroundColor: '#0e3627',
    borderRadius: radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  primaryTagText: {
    color: colors.green,
    fontSize: 9.5,
    fontWeight: '700',
  },
  emptyPad: {
    padding: spacing.md,
  },
  mutedText: {
    color: colors.muted,
    fontSize: 11,
  },
  logsCard: {
    backgroundColor: colors.topbar,
    maxHeight: 260,
  },
  logsText: {
    color: colors.ink2,
    fontFamily: 'monospace',
    fontSize: 10.5,
    lineHeight: 15,
  },
  mgmtGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  mgmtBtn: {
    width: '23%',
    flexGrow: 1,
    paddingVertical: 9,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  mgmtBtnDanger: {
    backgroundColor: '#290f19',
    borderColor: colors.red,
  },
  mgmtText: {
    color: colors.white,
    fontSize: 9.5,
    fontWeight: '600',
  },
  sheetStack: {
    gap: spacing.sm,
  },
});
