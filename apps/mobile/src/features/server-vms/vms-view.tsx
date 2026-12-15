// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmItem, VmOsFamily } from '@servix/types';
import React, { useMemo, useState } from 'react';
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
  Cpu,
  Database,
  HardDrive,
  Layers,
  Monitor,
  Network,
  Play,
  Plus,
  RotateCw,
  Settings,
  Square,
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
import { bytes, dateTime } from '@/lib/format';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import {
  useCloneVm,
  useCreateVm,
  useVmAction,
} from './api/actions/use-vm-actions';
import {
  useVmActivity,
  useVmIsos,
  useVmNetworks,
  useVmPools,
  useVmSnapshots,
  useVmSummary,
  useVmTemplates,
  useVms,
} from './api/queries';

type VmTab = 'overview' | 'vms' | 'storage' | 'networks' | 'templates';
type VmFilter = 'all' | 'running' | 'stopped';

const OS_CHOICES: { key: VmOsFamily; label: string; color: string }[] = [
  { key: 'ubuntu', label: 'Ubuntu', color: '#e95420' },
  { key: 'windows', label: 'Windows', color: '#00a4ef' },
  { key: 'debian', label: 'Debian', color: '#d70a53' },
  { key: 'other', label: 'Other', color: '#8b5cf6' },
];

function getOsBadgeColor(osFamily?: string | null): { bg: string; fg: string; tag: string } {
  switch (osFamily) {
    case 'ubuntu':
      return { bg: '#3b1b11', fg: '#fb923c', tag: 'UB' };
    case 'windows':
      return { bg: '#0c2747', fg: '#38bdf8', tag: 'WIN' };
    case 'debian':
      return { bg: '#3b1022', fg: '#f43f5e', tag: 'DEB' };
    case 'kali':
      return { bg: '#112545', fg: '#60a5fa', tag: 'KALI' };
    case 'almalinux':
    case 'fedora':
      return { bg: '#16294a', fg: '#818cf8', tag: 'LNX' };
    default:
      return { bg: '#1f1642', fg: '#a78bfa', tag: 'VM' };
  }
}

export interface VmsViewProps {
  serverId?: string;
  onOpenVm?: (name: string) => void;
}

export function VmsView({ serverId: propServerId, onOpenVm }: VmsViewProps = {}) {
  const router = useRouter();
  const { server, serverId: ctxServerId, activePeer, isRemotePeer, hasScope } = useCurrentServer();
  const serverId = propServerId ?? ctxServerId;

  const meQuery = useMe(serverId);
  const allowed = !meQuery.data || hasAreaAccess(meQuery.data, 'vms');
  const canReadVm = !isRemotePeer || (Boolean(activePeer?.supportsRemoteAdmin) && hasScope('vms:read'));
  const canOperate = isRemotePeer
    ? Boolean(activePeer?.supportsRemoteAdmin) && hasScope('vms:manage')
    : !meQuery.data || hasPermission(meQuery.data, 'server:operate');
  const canManage = isRemotePeer
    ? Boolean(activePeer?.supportsRemoteAdmin) && hasScope('vms:manage')
    : !meQuery.data || hasPermission(meQuery.data, 'server:manage');

  const summaryQuery = useVmSummary(serverId);
  const vmsQuery = useVms(serverId);
  const activityQuery = useVmActivity(serverId, 8);
  const poolsQuery = useVmPools(serverId);
  const isosQuery = useVmIsos(serverId);
  const networksQuery = useVmNetworks(serverId);
  const templatesQuery = useVmTemplates(serverId);
  const snapshotsQuery = useVmSnapshots(serverId);

  const actionMutation = useVmAction(serverId);
  const createVmMutation = useCreateVm(serverId);
  const cloneVmMutation = useCloneVm(serverId);

  const [activeTab, setActiveTab] = useState<VmTab>('overview');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<VmFilter>('all');

  // Create VM 5-step wizard
  const [createOpen, setCreateOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [vmName, setVmName] = useState('Ubuntu-Desktop');
  const [vmDesc, setVmDesc] = useState('Ubuntu 26.04 LTS Desktop');
  const [vmOs, setVmOs] = useState<VmOsFamily>('ubuntu');
  const [vmFirmware, setVmFirmware] = useState<'uefi' | 'bios'>('uefi');
  const [vmVcpus, setVmVcpus] = useState('4');
  const [vmMemGb, setVmMemGb] = useState('8');
  const [vmDiskGb, setVmDiskGb] = useState('60');
  const [vmNetwork, setVmNetwork] = useState('default');

  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneSource, setCloneSource] = useState('');
  const [cloneTarget, setCloneTarget] = useState('');

  const filteredVms = useMemo(() => {
    const list = vmsQuery.data ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((vm) => {
      if (filter === 'running' && vm.state !== 'running') return false;
      if (filter === 'stopped' && vm.state === 'running') return false;
      if (!q) return true;
      return (
        vm.name.toLowerCase().includes(q) ||
        (vm.os ?? '').toLowerCase().includes(q)
      );
    });
  }, [vmsQuery.data, filter, search]);

  const handleOpenVm = (vm: VmItem) => {
    if (!canReadVm) return;
    if (onOpenVm) {
      onOpenVm(vm.name);
      return;
    }
    router.push(`/${serverId}/vms/${encodeURIComponent(vm.name)}` as never);
  };

  const handleCreateVm = () => {
    createVmMutation.mutate(
      {
        name: vmName.trim() || 'ubuntu-vm',
        description: vmDesc.trim() || undefined,
        osFamily: vmOs,
        vcpus: Math.max(1, Number(vmVcpus) || 2),
        memoryMb: Math.max(512, (Number(vmMemGb) || 4) * 1024),
        diskGb: Math.max(10, Number(vmDiskGb) || 40),
        firmware: vmFirmware,
        network: vmNetwork.trim() || undefined,
      },
      {
        onSuccess: () => {
          setWizardStep(1);
          setCreateOpen(false);
        },
      },
    );
  };

  if (!allowed) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="vms" title={t('Virtual Machine')} />
        <View style={styles.content}>
          <ErrorState
            title={t('Access restricted')}
            message={t('Your role does not allow access to Virtual Machines.')}
          />
        </View>
      </View>
    );
  }

  const summary = summaryQuery.data;
  const kvmUnavailable =
    (summary && (!summary.libvirt.available || !summary.kvm)) ||
    (vmsQuery.isError && !vmsQuery.data);

  if (kvmUnavailable) {
    const missingKvmDevice = Boolean(summary && !summary.kvm);
    const reasonText = missingKvmDevice
      ? t(
          '/dev/kvm does not exist on this host. This server does not expose KVM hardware virtualization (on a VPS, nested virtualization must be enabled by the provider).',
        )
      : summary?.libvirt.reason ||
        (vmsQuery.error instanceof Error ? vmsQuery.error.message : null) ||
        t('libvirt / QEMU is not installed or running on this host.');

    const hintText = missingKvmDevice
      ? summary?.libvirt.available
        ? t(
            'libvirt ({version}) is installed, but hardware virtualization (/dev/kvm) is required to create or run KVM virtual machines.',
            { version: summary.libvirt.version ?? 'available' },
          )
        : t(
            'Enable Intel VT-x / AMD-V in BIOS (or nested virtualization on your VPS provider), then ensure KVM and libvirt are installed in Server Tools.',
          )
      : t('Install KVM and libvirt from Settings › Server Tools and start libvirtd.');

    return (
      <View style={styles.screen}>
        <AppHeader
          activeNav="vms"
          title={t('Virtual Machine')}
          subtitle={server.name}
          badge={
            <View style={styles.headerBadge}>
              <Monitor size={15} color={colors.cyan} />
            </View>
          }
        />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card style={styles.unavailableCard}>
            <Text style={styles.unavailableTitle}>
              {missingKvmDevice
                ? t('Hardware virtualization (/dev/kvm) is unavailable')
                : t('libvirt is not ready on this server')}
            </Text>
            <Text style={styles.unavailableMessage}>{reasonText}</Text>
            <Text style={styles.unavailableHint}>{hintText}</Text>
            <View style={styles.unavailableActions}>
              <Button
                label={t('Retry')}
                variant="secondary"
                onPress={() => {
                  void summaryQuery.refetch();
                  void vmsQuery.refetch();
                }}
              />
            </View>
          </Card>
        </ScrollView>
      </View>
    );
  }

  if (vmsQuery.isPending && !vmsQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="vms" title={t('Virtual Machine')} />
        <View style={styles.content}>
          <Skeleton height={64} />
          <Skeleton height={90} />
          <Skeleton height={90} />
        </View>
      </View>
    );
  }
  const hostMemPct =
    summary && summary.host.memTotal > 0
      ? Math.round((summary.host.memUsed / summary.host.memTotal) * 100)
      : 0;
  const hostStoragePct =
    summary && summary.host.storageTotal > 0
      ? Math.round((summary.host.storageUsed / summary.host.storageTotal) * 100)
      : 0;

  return (
    <View style={styles.screen}>
      <AppHeader
        activeNav="vms"
        title={t('Virtual Machine')}
        subtitle={activePeer?.displayName ?? server.name}
        badge={
          <View style={styles.headerBadge}>
            <Monitor size={15} color={colors.cyan} />
          </View>
        }
        rightSlot={
          canManage ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Create VM')}
              onPress={() => setCreateOpen(true)}
              style={styles.headerIconBtn}
            >
              <Plus size={18} color={colors.white} />
            </Pressable>
          ) : null
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={vmsQuery.isRefetching}
            onRefresh={() => {
              void summaryQuery.refetch();
              void vmsQuery.refetch();
              void activityQuery.refetch();
            }}
          />
        }
      >
        <RemotePeerBanner />
        {activeTab !== 'overview' ? (
          <Button
            label={t('Back to Overview')}
            size="sm"
            variant="secondary"
            onPress={() => setActiveTab('overview')}
          />
        ) : null}

        {/* 4 Top KPI Cards */}
        {summary ? (
          <View style={styles.kpiRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setActiveTab('vms')}
              style={[
                styles.kpiCard,
                { borderColor: '#195e73', backgroundColor: '#09222c' },
              ]}
            >
              <Monitor size={14} color={colors.cyan} />
              <Text style={styles.kpiLabel}>{t('VMs')}</Text>
              <Text style={styles.kpiVal}>{summary.total}</Text>
              <Text style={[styles.kpiSub, { color: colors.green }]}>
                ({summary.running} {t('Running')})
              </Text>
            </Pressable>

            <View
              style={[
                styles.kpiCard,
                { borderColor: '#4a3394', backgroundColor: '#171130' },
              ]}
            >
              <Cpu size={14} color={colors.purple} />
              <Text style={styles.kpiLabel}>{t('vCPU')}</Text>
              <Text style={styles.kpiVal}>{summary.host.threads}</Text>
              <Text style={styles.kpiSub}>
                ({summary.host.cores} {t('Cores')})
              </Text>
            </View>

            <View
              style={[
                styles.kpiCard,
                { borderColor: '#1d4d8c', backgroundColor: '#0a1c36' },
              ]}
            >
              <Database size={14} color={colors.brand2} />
              <Text style={styles.kpiLabel}>{t('Memory')}</Text>
              <Text style={styles.kpiVal}>{bytes(summary.host.memTotal)}</Text>
              <Text style={styles.kpiSub}>({bytes(summary.host.memUsed)})</Text>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => setActiveTab('storage')}
              style={[
                styles.kpiCard,
                { borderColor: '#4c2882', backgroundColor: '#19102c' },
              ]}
            >
              <HardDrive size={14} color="#c084fc" />
              <Text style={styles.kpiLabel}>{t('Storage')}</Text>
              <Text style={styles.kpiVal}>{bytes(summary.host.storageTotal)}</Text>
              <Text style={styles.kpiSub}>
                ({bytes(summary.host.storageUsed)})
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Virtualization Engine & Host Resources on Overview Tab */}
        {activeTab === 'overview' && summary ? (
          <>
            <Card style={styles.engineCard}>
              <View style={styles.rowBetween}>
                <View style={styles.engineLeft}>
                  <Settings size={18} color={colors.ink2} />
                  <View>
                    <Text style={styles.cardTitle}>{t('Virtualization Engine')}</Text>
                    <View style={styles.engineStatusRow}>
                      <View
                        style={[
                          styles.stateDot,
                          {
                            backgroundColor: summary.libvirt.available
                              ? colors.green
                              : colors.amber,
                          },
                        ]}
                      />
                      <Text style={styles.engineText}>
                        KVM (QEMU) ·{' '}
                        {summary.libvirt.available ? t('Running') : t('Unavailable')}
                      </Text>
                    </View>
                  </View>
                </View>
                <Text style={styles.versionMeta}>
                  {summary.libvirt.version ? `libvirt ${summary.libvirt.version}` : 'KVM'}
                </Text>
              </View>
            </Card>

            <Card style={styles.engineCard}>
              <Text style={styles.cardTitle}>{t('Resource Usage (Host)')}</Text>
              <View style={styles.ringsRow}>
                <View style={styles.ringCol}>
                  <GaugeRingSvg
                    pct={summary.host.cpuPct}
                    color={colors.green}
                    label={t('CPU')}
                    size={54}
                  />
                  <Text style={styles.ringLabel}>{t('CPU')}</Text>
                </View>
                <View style={styles.ringCol}>
                  <GaugeRingSvg
                    pct={hostMemPct}
                    color={colors.brand}
                    label={t('Memory')}
                    size={54}
                  />
                  <Text style={styles.ringLabel}>{t('Memory')}</Text>
                  <Text style={styles.ringSub}>
                    {bytes(summary.host.memUsed)} / {bytes(summary.host.memTotal)}
                  </Text>
                </View>
                <View style={styles.ringCol}>
                  <GaugeRingSvg
                    pct={hostStoragePct}
                    color={colors.amber}
                    label={t('Storage')}
                    size={54}
                  />
                  <Text style={styles.ringLabel}>{t('Storage')}</Text>
                  <Text style={styles.ringSub}>
                    {bytes(summary.host.storageUsed)} / {bytes(summary.host.storageTotal)}
                  </Text>
                </View>
              </View>
            </Card>

            <Card style={styles.engineCard}>
              <Text style={styles.cardTitle}>{t('Quick Actions')}</Text>
              <View style={styles.quickGrid}>
                {canManage ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setCreateOpen(true)}
                      style={styles.quickBtn}
                    >
                      <Plus size={15} color={colors.purple} />
                      <Text style={styles.quickBtnText}>{t('Create VM')}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        const first = vmsQuery.data?.[0]?.name ?? 'ubuntu-vm';
                        setCloneSource(first);
                        setCloneTarget(`${first}-clone`);
                        setCloneOpen(true);
                      }}
                      style={styles.quickBtn}
                    >
                      <Copy size={15} color={colors.brand2} />
                      <Text style={styles.quickBtnText}>{t('Clone VM')}</Text>
                    </Pressable>
                  </>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveTab('vms')}
                  style={styles.quickBtn}
                >
                  <Monitor size={15} color={colors.cyan} />
                  <Text style={styles.quickBtnText}>{t('VMs')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveTab('storage')}
                  style={styles.quickBtn}
                >
                  <HardDrive size={15} color={colors.brand2} />
                  <Text style={styles.quickBtnText}>{t('Storage')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveTab('networks')}
                  style={styles.quickBtn}
                >
                  <Network size={15} color={colors.green} />
                  <Text style={styles.quickBtnText}>{t('Networks')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveTab('templates')}
                  style={styles.quickBtn}
                >
                  <Layers size={15} color={colors.amber} />
                  <Text style={styles.quickBtnText}>{t('Templates')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveTab('storage')}
                  style={styles.quickBtn}
                >
                  <Camera size={15} color={colors.cyan} />
                  <Text style={styles.quickBtnText}>{t('Snapshots')}</Text>
                </Pressable>
              </View>
            </Card>
          </>
        ) : null}

        {/* VMs List (Shown on Overview & VMs tabs) */}
        {activeTab === 'overview' || activeTab === 'vms' ? (
          <View style={styles.sectionStack}>
            <TextField
              placeholder={t('Search virtual machines...')}
              value={search}
              onChangeText={setSearch}
            />

            <View style={styles.filterTabs}>
              {(['all', 'running', 'stopped'] as const).map((f) => (
                <Pressable
                  key={f}
                  accessibilityRole="button"
                  onPress={() => setFilter(f)}
                  style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      filter === f && styles.filterTextActive,
                    ]}
                  >
                    {f === 'all'
                      ? `${t('All')} (${vmsQuery.data?.length ?? 0})`
                      : f === 'running'
                        ? `${t('Running')} (${summary?.running ?? 0})`
                        : `${t('Stopped')} (${summary?.stopped ?? 0})`}
                  </Text>
                </Pressable>
              ))}
            </View>

            {filteredVms.length === 0 ? (
              <EmptyState
                title={t('No virtual machines found')}
                description={t('Create a new VM or adjust your filter.')}
              />
            ) : (
              <View style={styles.vmList}>
                {filteredVms.map((vm) => {
                  const isRunning = vm.state === 'running';
                  const badge = getOsBadgeColor(vm.osFamily);
                  return (
                    <Card key={vm.name} padded={false} style={styles.vmCard}>
                      <View style={styles.vmRow}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => handleOpenVm(vm)}
                          style={styles.vmMainPress}
                        >
                          <View
                            style={[
                              styles.osBadge,
                              { backgroundColor: badge.bg },
                            ]}
                          >
                            <Text style={[styles.osBadgeText, { color: badge.fg }]}>
                              {badge.tag}
                            </Text>
                          </View>

                          <View style={styles.vmInfoCol}>
                            <Text style={styles.vmName} numberOfLines={1}>
                              {vm.name}
                            </Text>
                            <View style={styles.vmMetaRow}>
                              <View
                                style={[
                                  styles.stateDot,
                                  {
                                    backgroundColor: isRunning
                                      ? colors.green
                                      : colors.muted,
                                  },
                                ]}
                              />
                              <Text
                                style={[
                                  styles.vmStateText,
                                  {
                                    color: isRunning ? colors.green : colors.muted,
                                  },
                                ]}
                              >
                                {isRunning ? t('Running') : t('Stopped')}
                              </Text>
                              <Text style={styles.vmSpecsText}>
                                {vm.vcpus} vCPU | {bytes(vm.memMax)}
                                {vm.diskCapacity ? ` | ${bytes(vm.diskCapacity)}` : ''}
                              </Text>
                            </View>
                          </View>
                        </Pressable>

                        {canOperate ? (
                          <View style={styles.vmActions}>
                            {isRunning ? (
                              <>
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={t('Stop')}
                                  onPress={() =>
                                    actionMutation.mutate({
                                      name: vm.name,
                                      action: 'shutdown',
                                    })
                                  }
                                  style={styles.vmActBtn}
                                >
                                  <Square size={12} color={colors.ink} />
                                </Pressable>
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={t('Reboot')}
                                  onPress={() =>
                                    actionMutation.mutate({
                                      name: vm.name,
                                      action: 'reboot',
                                    })
                                  }
                                  style={styles.vmActBtn}
                                >
                                  <RotateCw size={12} color={colors.ink2} />
                                </Pressable>
                              </>
                            ) : (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={t('Start')}
                                onPress={() =>
                                  actionMutation.mutate({
                                    name: vm.name,
                                    action: 'start',
                                  })
                                }
                                style={[styles.vmActBtn, styles.vmActStart]}
                              >
                                <Play size={12} color={colors.green} />
                              </Pressable>
                            )}
                          </View>
                        ) : null}
                      </View>
                    </Card>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        {/* Recent Activity on Overview */}
        {activeTab === 'overview' && (activityQuery.data ?? []).length > 0 ? (
          <Card padded={false}>
            <View style={styles.cardHeaderPad}>
              <Text style={styles.cardTitle}>{t('Recent Activity')}</Text>
            </View>
            {(activityQuery.data ?? []).map((act, idx) => (
              <ListRow
                key={act.id}
                title={act.title}
                subtitle={`${act.detail ? `${act.detail} · ` : ''}${dateTime(act.at)}`}
                borderBottom={idx < (activityQuery.data?.length ?? 0) - 1}
              />
            ))}
          </Card>
        ) : null}

        {/* Storage Pools, ISOs & Snapshots Tab */}
        {activeTab === 'storage' ? (
          <View style={styles.sectionStack}>
            <Card padded={false}>
              <View style={styles.cardHeaderPad}>
                <Text style={styles.cardTitle}>{t('Storage Pools')}</Text>
              </View>
              {(poolsQuery.data ?? []).map((pool, idx) => (
                <ListRow
                  key={pool.name}
                  title={pool.name}
                  subtitle={`${pool.state} · ${bytes(pool.allocation)} / ${bytes(pool.capacity)} (${pool.path ?? ''})`}
                  borderBottom={idx < (poolsQuery.data?.length ?? 0) - 1}
                />
              ))}
            </Card>

            <Card padded={false}>
              <View style={styles.cardHeaderPad}>
                <Text style={styles.cardTitle}>{t('ISO Images')}</Text>
              </View>
              {(isosQuery.data ?? []).length === 0 ? (
                <View style={styles.emptyPad}>
                  <Text style={styles.mutedText}>{t('No ISO images in storage pools.')}</Text>
                </View>
              ) : (
                (isosQuery.data ?? []).map((iso, idx) => (
                  <ListRow
                    key={iso.path}
                    title={iso.name}
                    subtitle={`${iso.pool} · ${bytes(iso.size)}`}
                    borderBottom={idx < (isosQuery.data?.length ?? 0) - 1}
                  />
                ))
              )}
            </Card>

            <Card padded={false}>
              <View style={styles.cardHeaderPad}>
                <Text style={styles.cardTitle}>{t('Snapshots')}</Text>
              </View>
              {(snapshotsQuery.data ?? []).length === 0 ? (
                <View style={styles.emptyPad}>
                  <Text style={styles.mutedText}>{t('No snapshots found.')}</Text>
                </View>
              ) : (
                (snapshotsQuery.data ?? []).map((snap, idx) => (
                  <ListRow
                    key={`${snap.name}-${idx}`}
                    title={snap.name}
                    subtitle={`${snap.state}${snap.createdAt ? ` · ${dateTime(snap.createdAt)}` : ''}`}
                    borderBottom={idx < (snapshotsQuery.data?.length ?? 0) - 1}
                  />
                ))
              )}
            </Card>
          </View>
        ) : null}

        {/* Virtual Networks Tab */}
        {activeTab === 'networks' ? (
          <Card padded={false}>
            <View style={styles.cardHeaderPad}>
              <Text style={styles.cardTitle}>{t('Virtual Networks')}</Text>
            </View>
            {(networksQuery.data ?? []).length === 0 ? (
              <View style={styles.emptyPad}>
                <Text style={styles.mutedText}>{t('No virtual networks configured.')}</Text>
              </View>
            ) : (
              (networksQuery.data ?? []).map((net, idx) => (
                <ListRow
                  key={net.name}
                  title={net.name}
                  subtitle={`${net.active ? t('Active') : t('Inactive')} · ${net.bridge ?? 'virbr0'} · ${net.subnet ?? 'NAT'}`}
                  borderBottom={idx < (networksQuery.data?.length ?? 0) - 1}
                />
              ))
            )}
          </Card>
        ) : null}

        {/* Templates Tab */}
        {activeTab === 'templates' ? (
          <Card padded={false}>
            <View style={styles.cardHeaderPad}>
              <Text style={styles.cardTitle}>{t('VM Templates')}</Text>
            </View>
            {(templatesQuery.data ?? []).map((tpl, idx) => (
              <ListRow
                key={tpl.key}
                title={tpl.name}
                subtitle={`${tpl.description} · ${tpl.vcpus} vCPU · ${Math.round(tpl.memoryMb / 1024)} GB RAM · ${tpl.diskGb} GB`}
                borderBottom={idx < (templatesQuery.data?.length ?? 0) - 1}
                onPress={() => {
                  setVmName(tpl.key);
                  setVmDesc(tpl.name);
                  setVmOs(tpl.osFamily);
                  setVmVcpus(String(tpl.vcpus));
                  setVmMemGb(String(Math.max(1, Math.round(tpl.memoryMb / 1024))));
                  setVmDiskGb(String(tpl.diskGb));
                  setCreateOpen(true);
                }}
              />
            ))}
          </Card>
        ) : null}
      </ScrollView>

      {/* Floating + Create VM CTA */}
      {canManage && (activeTab === 'overview' || activeTab === 'vms') ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setCreateOpen(true)}
          style={styles.fabBtn}
        >
          <Plus size={14} color={colors.white} />
          <Text style={styles.fabText}>{t('Create VM')}</Text>
        </Pressable>
      ) : null}

      {/* Create Virtual Machine 5-Step Wizard Sheet (matching Screen 3 of C12AB0F4) */}
      <Sheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('Create Virtual Machine')}
      >
        <View style={styles.wizardStack}>
          <View style={styles.stepperRow}>
            {[
              { num: 1 as const, label: tk('General') },
              { num: 2 as const, label: tk('Resources') },
              { num: 3 as const, label: tk('Storage') },
              { num: 4 as const, label: tk('Network') },
              { num: 5 as const, label: tk('Review') },
            ].map((s) => {
              const active = wizardStep === s.num;
              const done = wizardStep > s.num;
              return (
                <Pressable
                  key={s.num}
                  accessibilityRole="button"
                  onPress={() => setWizardStep(s.num)}
                  style={styles.stepCol}
                >
                  <View
                    style={[
                      styles.stepCircle,
                      (active || done) && styles.stepCircleActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.stepNum,
                        (active || done) && styles.stepNumActive,
                      ]}
                    >
                      {s.num}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      active && styles.stepLabelActive,
                    ]}
                  >
                    {t(s.label)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {wizardStep === 1 ? (
            <View style={styles.wizardStack}>
              <TextField
                label={t('Name *')}
                value={vmName}
                onChangeText={setVmName}
              />
              <TextField
                label={t('Description')}
                value={vmDesc}
                onChangeText={setVmDesc}
              />
              <Text style={styles.fieldLabel}>{t('OS / Template')}</Text>
              <View style={styles.osGrid}>
                {OS_CHOICES.map((os) => (
                  <Pressable
                    key={os.key}
                    accessibilityRole="button"
                    onPress={() => setVmOs(os.key)}
                    style={[
                      styles.osChoiceCard,
                      vmOs === os.key && styles.osChoiceActive,
                    ]}
                  >
                    <View
                      style={[styles.osDot, { backgroundColor: os.color }]}
                    />
                    <Text style={styles.osChoiceLabel}>{os.label}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.fieldLabel}>{t('Firmware')}</Text>
              <View style={styles.osGrid}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setVmFirmware('uefi')}
                  style={[
                    styles.osChoiceCard,
                    vmFirmware === 'uefi' && styles.osChoiceActive,
                  ]}
                >
                  <Text style={styles.osChoiceLabel}>{t('UEFI (OVMF)')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setVmFirmware('bios')}
                  style={[
                    styles.osChoiceCard,
                    vmFirmware === 'bios' && styles.osChoiceActive,
                  ]}
                >
                  <Text style={styles.osChoiceLabel}>{t('BIOS (Legacy)')}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {wizardStep === 2 ? (
            <View style={styles.wizardStack}>
              <TextField
                label={t('vCPU Cores')}
                value={vmVcpus}
                onChangeText={setVmVcpus}
                keyboardType="numeric"
              />
              <TextField
                label={t('Memory (GB)')}
                value={vmMemGb}
                onChangeText={setVmMemGb}
                keyboardType="numeric"
              />
            </View>
          ) : null}

          {wizardStep === 3 ? (
            <View style={styles.wizardStack}>
              <TextField
                label={t('Primary Disk Size (GB)')}
                value={vmDiskGb}
                onChangeText={setVmDiskGb}
                keyboardType="numeric"
              />
            </View>
          ) : null}

          {wizardStep === 4 ? (
            <View style={styles.wizardStack}>
              <TextField
                label={t('Network / Bridge')}
                value={vmNetwork}
                onChangeText={setVmNetwork}
              />
            </View>
          ) : null}

          {wizardStep === 5 ? (
            <Card padded={false}>
              <ListRow title={t('Name')} subtitle={vmName} borderBottom />
              <ListRow title={t('OS Family')} subtitle={vmOs} borderBottom />
              <ListRow title={t('Firmware')} subtitle={vmFirmware.toUpperCase()} borderBottom />
              <ListRow
                title={t('Resources')}
                subtitle={`${vmVcpus} vCPU · ${vmMemGb} GB RAM · ${vmDiskGb} GB Disk`}
                borderBottom
              />
              <ListRow title={t('Network')} subtitle={vmNetwork} />
            </Card>
          ) : null}

          <View style={styles.wizardFooter}>
            <Button
              label={wizardStep === 1 ? t('Cancel') : t('Back')}
              variant="secondary"
              size="sm"
              onPress={() => {
                if (wizardStep === 1) {
                  setCreateOpen(false);
                } else {
                  setWizardStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5);
                }
              }}
            />
            {wizardStep < 5 ? (
              <Button
                label={t('Next →')}
                size="sm"
                onPress={() => setWizardStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5)}
              />
            ) : (
              <Button
                label={t('Create VM')}
                size="sm"
                loading={createVmMutation.isPending}
                onPress={handleCreateVm}
              />
            )}
          </View>
        </View>
      </Sheet>

      {/* Clone VM Sheet */}
      <Sheet
        visible={cloneOpen}
        onClose={() => setCloneOpen(false)}
        title={t('Clone Virtual Machine')}
      >
        <View style={styles.wizardStack}>
          <TextField
            label={t('Source VM')}
            value={cloneSource}
            onChangeText={setCloneSource}
          />
          <TextField
            label={t('New VM Name')}
            value={cloneTarget}
            onChangeText={setCloneTarget}
          />
          <Button
            label={t('Clone VM')}
            size="sm"
            loading={cloneVmMutation.isPending}
            onPress={() => {
              cloneVmMutation.mutate(
                { name: cloneSource.trim(), newName: cloneTarget.trim() },
                { onSuccess: () => setCloneOpen(false) },
              );
            }}
          />
        </View>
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
    padding: spacing.sm,
    gap: spacing.sm,
    paddingBottom: 64,
  },
  headerBadge: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    backgroundColor: '#09222c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtn: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 6,
  },
  kpiCard: {
    flex: 1,
    borderRadius: radii.card,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 5,
    alignItems: 'center',
    gap: 2,
  },
  kpiLabel: {
    color: colors.ink2,
    fontSize: 9.5,
    fontWeight: '600',
  },
  kpiVal: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '800',
  },
  kpiSub: {
    color: colors.muted,
    fontSize: 8.5,
    fontWeight: '600',
  },
  engineCard: {
    gap: spacing.xs,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  engineLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  cardHeaderPad: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: 4,
  },
  engineStatusRow: {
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
  engineText: {
    color: colors.ink2,
    fontSize: 10.5,
    fontWeight: '600',
  },
  versionMeta: {
    color: colors.muted,
    fontSize: 10,
    fontFamily: 'monospace',
  },
  ringsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    paddingVertical: 2,
  },
  ringCol: {
    alignItems: 'center',
    gap: 2,
  },
  ringLabel: {
    color: colors.ink2,
    fontSize: 10,
    fontWeight: '600',
  },
  ringSub: {
    color: colors.muted,
    fontSize: 8.5,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickBtn: {
    width: '23%',
    flexGrow: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  quickBtnText: {
    color: colors.ink,
    fontSize: 9.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  sectionStack: {
    gap: 6,
  },
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: colors.panel2,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 2,
    gap: 2,
  },
  filterBtn: {
    flex: 1,
    paddingVertical: 4,
    borderRadius: 4,
    alignItems: 'center',
  },
  filterBtnActive: {
    backgroundColor: colors.purpleDeep,
  },
  filterText: {
    color: colors.muted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  filterTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  vmList: {
    gap: 6,
  },
  vmCard: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
  },
  vmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  vmMainPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  osBadge: {
    width: 32,
    height: 32,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  osBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  vmInfoCol: {
    flex: 1,
    gap: 1,
  },
  vmName: {
    color: colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  vmMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  vmStateText: {
    fontSize: 10,
    fontWeight: '700',
  },
  vmSpecsText: {
    color: colors.muted,
    fontSize: 10,
  },
  vmActions: {
    flexDirection: 'row',
    gap: 5,
  },
  vmActBtn: {
    width: 28,
    height: 28,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vmActStart: {
    borderColor: colors.green,
  },
  emptyPad: {
    padding: spacing.md,
  },
  mutedText: {
    color: colors.muted,
    fontSize: 11,
  },
  fabBtn: {
    position: 'absolute',
    right: 12,
    bottom: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.purpleDeep,
    borderWidth: 1,
    borderColor: colors.purple,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  fabText: {
    color: colors.white,
    fontSize: 11.5,
    fontWeight: '700',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 6,
    paddingHorizontal: spacing.xs,
    backgroundColor: colors.topbar,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  bottomTab: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  bottomTabActive: {
    backgroundColor: '#1b143b',
  },
  bottomTabLabel: {
    color: colors.muted,
    fontSize: 9.5,
    fontWeight: '600',
  },
  bottomTabLabelActive: {
    color: colors.white,
    fontWeight: '700',
  },
  wizardStack: {
    gap: spacing.sm,
  },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  stepCol: {
    alignItems: 'center',
    gap: 2,
    flex: 1,
  },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  stepNum: {
    color: colors.muted,
    fontSize: 10.5,
    fontWeight: '700',
  },
  stepNumActive: {
    color: colors.white,
  },
  stepLabel: {
    color: colors.muted,
    fontSize: 9.5,
  },
  stepLabelActive: {
    color: colors.white,
    fontWeight: '700',
  },
  fieldLabel: {
    color: colors.ink2,
    fontSize: 11.5,
    fontWeight: '600',
  },
  osGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  osChoiceCard: {
    flex: 1,
    minWidth: '22%',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    gap: 4,
  },
  osChoiceActive: {
    backgroundColor: '#1e1645',
    borderColor: colors.purple,
  },
  osDot: {
    width: 10,
    height: 10,
    borderRadius: radii.pill,
  },
  osChoiceLabel: {
    color: colors.white,
    fontSize: 10.5,
    fontWeight: '600',
  },
  wizardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  unavailableCard: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  unavailableTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  unavailableMessage: {
    color: colors.ink2,
    fontSize: 12.5,
    lineHeight: 18,
  },
  unavailableHint: {
    color: colors.muted,
    fontSize: 11.5,
    lineHeight: 17,
  },
  unavailableActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
