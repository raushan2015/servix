// Author: RAUSHAN KUMAR CHAUDHARY
import { BuildsPanel } from './builds-panel';
import { ResourceManagerPanel } from './resource-manager-panel';
import type { ComputeDiagnosticTemplate, ComputeProtectionState, ComputeSchedulingMode } from '@servix/types';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePolicyField } from './use-policy-field';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { EmptyState } from '@/components/empty-state';
import { Section } from '@/components/section';
import { StatusPill, type StatusTone } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { formatRoleLabel } from '@/features/connect/components/remote-peer-banner';
import { useConnectIdentity } from '@/features/connect/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  useMobileCancelComputeWorkload,
  useMobileCancelLogicalPlan,
  useMobileCancelMigration,
  useMobileClearEmergencyStopCompute,
  useMobileEmergencyStopCompute,
  useMobileRebalanceCompute,
  useMobileReleaseComputeReservation,
  useMobileRunComputeDiagnostic,
  useMobileScaleComputeService,
  useMobileToggleResourceSharing,
  useMobileUpdateComputePolicy,
  useMobileUpdateComputeScheduler,
} from './api/actions';
import {
  useMobileComputeBatches,
  useMobileComputeComparison,
  useMobileComputeCooperation,
  useMobileComputeDiagnostics,
  useMobileComputeImagePulls,
  useMobileComputeMigrations,
  useMobileComputePlans,
  useMobileComputePolicy,
  useMobileComputePool,
  useMobileComputeProtection,
  useMobileComputeProtectionEvents,
  useMobileComputeReservations,
  useMobileComputeScheduler,
  useMobileComputeServices,
  useMobileComputeWorkloads,
} from './api/queries';

type ComputeTab = 'overview' | 'nodes' | 'planner' | 'workloads' | 'services' | 'migrations' | 'cooperation' | 'scheduler' | 'policies' | 'protection' | 'allocations' | 'diagnostics' | 'activity';

const TABS: { id: ComputeTab; labelKey: string }[] = [
  { id: 'overview', labelKey: tk('Overview') },
  { id: 'nodes', labelKey: tk('Nodes') },
  { id: 'planner', labelKey: tk('Planner') },
  { id: 'workloads', labelKey: tk('Workloads') },
  { id: 'services', labelKey: tk('Services') },
  { id: 'migrations', labelKey: tk('Migrations') },
  { id: 'cooperation', labelKey: tk('Cooperation') },
  { id: 'scheduler', labelKey: tk('Scheduler') },
  { id: 'policies', labelKey: tk('Policies') },
  { id: 'protection', labelKey: tk('Protection') },
  { id: 'allocations', labelKey: tk('Allocations') },
  { id: 'diagnostics', labelKey: tk('Diagnostics') },
  { id: 'activity', labelKey: tk('Activity') },
];

const SCHED_MODES: ComputeSchedulingMode[] = ['disabled', 'manual', 'automatic_assistance', 'balanced_execution', 'local_preferred'];

const DIAGNOSTIC_TEMPLATES: ComputeDiagnosticTemplate[] = [
  'cpu_quota_verify',
  'memory_limit_verify',
  'disk_io_verify',
  'pids_limit_verify',
  'reservation_contention_verify',
  'dynamic_throttle_verify',
  'emergency_stop_verify',
  'cleanup_verify',
];

function fmtBytes(bytes: number | null | undefined): string {
  if (bytes == null) return '—';
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function fmtCpu(m: number | null | undefined): string {
  if (m == null) return '—';
  return `${(m / 1000).toFixed(2)} CPU (${m}m)`;
}

function protectionTone(s: ComputeProtectionState): StatusTone {
  if (s === 'normal') return 'success';
  if (s === 'restricted' || s === 'throttling') return 'warning';
  if (s === 'critical' || s === 'emergency_stop') return 'danger';
  if (s === 'recovering') return 'info';
  return 'neutral';
}

export function ComputeView() {
  const { serverId, server, activePeer, isRemotePeer } = useCurrentServer();
  const { can, scopeId } = useMobileServerApi(serverId);
  // Native alerts can outlive the screen or a switch to another peer.
  const activeScope = useRef<string | null>(scopeId);
  useLayoutEffect(() => {
    activeScope.current = scopeId;
    return () => { activeScope.current = null; };
  }, [scopeId]);
  const me = useMe(serverId).data;
  const targetName = isRemotePeer ? (activePeer?.displayName ?? t('Remote Server')) : server.name;

  const [tab, setTab] = useState<ComputeTab>('overview');
  const [advanced, setAdvanced] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);

  const poolQ = useMobileComputePool(serverId, tab === 'overview' || tab === 'nodes');
  const plansQ = useMobileComputePlans(serverId, 20, tab === 'planner');
  const compQ = useMobileComputeComparison(serverId, tab === 'planner');
  const servicesQ = useMobileComputeServices(serverId, tab === 'services');
  const migrationsQ = useMobileComputeMigrations(serverId, 20, tab === 'migrations');
  const workloadsQ = useMobileComputeWorkloads(serverId, 50, tab === 'workloads');
  const batchesQ = useMobileComputeBatches(serverId, 20, tab === 'workloads');
  const pullsQ = useMobileComputeImagePulls(serverId, tab === 'workloads');
  const coopQ = useMobileComputeCooperation(serverId, tab === 'cooperation');
  const schedQ = useMobileComputeScheduler(serverId, tab === 'scheduler' || tab === 'overview');
  const policyQ = useMobileComputePolicy(serverId, tab === 'policies' || tab === 'protection');
  const protQ = useMobileComputeProtection(serverId, tab === 'protection');
  const reservationsQ = useMobileComputeReservations(serverId, 50, tab === 'allocations');
  const diagQ = useMobileComputeDiagnostics(serverId, 50, tab === 'diagnostics');
  const eventsQ = useMobileComputeProtectionEvents(serverId, 50, tab === 'activity');

  const updatePolicyMut = useMobileUpdateComputePolicy(serverId);
  const stopMut = useMobileEmergencyStopCompute(serverId);
  const clearStopMut = useMobileClearEmergencyStopCompute(serverId);
  const releaseMut = useMobileReleaseComputeReservation(serverId);
  const runDiagMut = useMobileRunComputeDiagnostic(serverId);
  const cancelWlMut = useMobileCancelComputeWorkload(serverId);
  const cancelPlanMut = useMobileCancelLogicalPlan(serverId);
  const cancelMigMut = useMobileCancelMigration(serverId);
  const updateSchedMut = useMobileUpdateComputeScheduler(serverId);
  const sharingPending = schedQ.data && (schedQ.data.sharingCleanupPending ||
    schedQ.data.appliedSharingRevision !== schedQ.data.configRevision);
  const sharingRevision = schedQ.data ? (
    <Text style={styles.metaText}>
      {t('Desired')} #{schedQ.data.configRevision} · {t('Applied Revision')}{' '}
      {schedQ.data.appliedSharingRevision == null ? '—' : `#${schedQ.data.appliedSharingRevision}`}
      {sharingPending ? ` · ${schedQ.data.sharingCleanupPending ? t('Cleanup') : t('Sharing')} · ${t('Pending')}` : ''}
    </Text>
  ) : null;
  const toggleSharingMut = useMobileToggleResourceSharing(serverId);
  const changeSharing = (enabled: boolean) => {
    if (enabled) {
      toggleSharingMut.mutate({ resourceSharingEnabled: true, drainAction: 'drain' });
      return;
    }
    const disable = (drainAction: 'drain' | 'reclaim') => {
      if (activeScope.current === scopeId) toggleSharingMut.mutate({ resourceSharingEnabled: false, drainAction });
    };
    Alert.alert(
      t('Disable Cooperative Resource Sharing'),
      t('Stopping resource sharing rejects all new incoming peer workloads and stops outgoing offloading while preserving ordinary local execution. Reclaim active shared workloads immediately or let them finish cleanly?'),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Disable (Graceful Drain)'), onPress: () => disable('drain') },
        { text: t('Disable & Reclaim Now'), style: 'destructive', onPress: () => disable('reclaim') },
      ],
    );
  };
  const rebalanceMut = useMobileRebalanceCompute(serverId);
  const scaleSvcMut = useMobileScaleComputeService(serverId);

  const canManageSched = (!me || hasPermission(me, 'compute:scheduler:manage')) && can('compute:scheduler:manage');
  const canCancelWl = (!me || hasPermission(me, 'compute:workloads:cancel')) && can('compute:workloads:cancel');

  const policy = policyQ.data?.policy;
  const policyKey = JSON.stringify([scopeId, policy?.policyRevision]);
  const [enabled, setEnabled] = usePolicyField(policyKey, policy ? policy.enabled : false);
  const [maxCpuStr, setMaxCpuStr] = usePolicyField(policyKey, policy ? String(policy.maxCpuMillicores || 1000) : '1000');
  const [maxMemMibStr, setMaxMemMibStr] = usePolicyField(policyKey, policy ? String(Math.max(256, Math.round(policy.maxMemoryBytes / (1024 * 1024)))) : '1024');
  const [criticalServices, setCriticalServices] = usePolicyField(policyKey, policy ? policy.criticalServices.join(', ') : 'servix-api,servix-agent');
  const [headroomStr, setHeadroomStr] = usePolicyField(policyKey, policy ? String(policy.minCpuHeadroomPct) : '25');
  const [selectedTpl, setSelectedTpl] = useState<ComputeDiagnosticTemplate>('cpu_quota_verify');
  const [policyMsg, setPolicyMsg] = useState<string | null>(null);

  const canManagePolicy = (!me || hasPermission(me, 'compute:policy:manage')) && can('compute:policy:manage');
  const canEmergencyStop = (!me || hasPermission(me, 'compute:emergency:stop')) && can('compute:emergency:stop');
  const canDiag = (!me || hasPermission(me, 'compute:diagnostics:run')) && can('compute:diagnostics:run');

  const localIdentity = useConnectIdentity(serverId, !isRemotePeer && tab === 'diagnostics' && !!me && hasPermission(me, 'connect:read'));
  const isProd = (isRemotePeer ? activePeer : localIdentity.data)?.roleLabel === 'production';
  const [cpuBudget, setCpuBudget] = useState('500');
  const [duration, setDuration] = useState('5');
  const validBudget = Number.isInteger(Number(cpuBudget)) && Number(cpuBudget) >= 100 && Number(cpuBudget) <= 8000 &&
    Number.isInteger(Number(duration)) && Number(duration) >= 2 && Number(duration) <= 60;
  // A confirmation covers one run on one target with these exact settings.
  const diagnostic = useMemo(() => ({
    scopeId, tab, isProd,
    input: {
      template: selectedTpl,
      runtime: 'restricted_host' as const,
      cpuMillicores: Number(cpuBudget),
      memoryBytes: 128 * 1024 * 1024,
      storageBytes: 64 * 1024 * 1024,
      pidsLimit: 16,
      durationSec: Number(duration),
    },
  }), [scopeId, tab, isProd, selectedTpl, cpuBudget, duration]);
  const [approval, setApproval] = useState<typeof diagnostic | null>(null);
  const confirmProd = isProd && approval === diagnostic;

  const onRefresh = () => {
    void poolQ.refetch();
    void policyQ.refetch();
    void protQ.refetch();
    void reservationsQ.refetch();
    void diagQ.refetch();
    void eventsQ.refetch();
  };

  return (
    <View style={styles.screen}>
      <AppHeader
        activeNav="settings"
        title={t('Servix Compute')}
        subtitle={tab === 'overview' || tab === 'nodes' ? t('All Authorized Nodes') : targetName}
        showBack
      />

      <View style={styles.tabRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRowContent}>
          {TABS.filter(item => tab !== 'overview' || advanced || ['overview', 'protection', 'activity'].includes(item.id)).map((item) => {
            const active = tab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setTab(item.id)}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t(item.labelKey)}</Text>
              </Pressable>
            );
          })}
          {tab === 'overview' && <Button size="sm" variant="ghost" label={advanced ? t('Show less') : t('Advanced tools')} onPress={() => setAdvanced(!advanced)} />}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={poolQ.isFetching} onRefresh={onRefresh} tintColor={colors.brand2} />}
      >
        {tab === 'overview' && !isRemotePeer && me?.role === 'owner' && hasPermission(me, 'server:manage') && <BuildsPanel key={serverId} serverId={serverId} />}
        {tab === 'overview' && poolQ.data && !advanced && <Text style={styles.metaText}>{t('Online nodes: {count}', { count: poolQ.data.onlineNodeCount })}</Text>}
        {tab === 'overview' && poolQ.data && advanced ? (
          <>
            {schedQ.data ? (
              <Section title={t('Resource Sharing Control')}>
                <Card>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{t('Master Resource Sharing')}</Text>
                    <Switch
                      value={schedQ.data.resourceSharingEnabled}
                      disabled={!canManageSched || toggleSharingMut.isPending}
                      onValueChange={changeSharing}
                    />
                  </View>
                  {sharingRevision}
                  {!sharingPending && (
                    <Text style={styles.metaText}>
                      {schedQ.data.resourceSharingEnabled
                        ? t('Active on {name}: follows per-peer policies & network-aware gates.', { name: targetName })
                        : t('Disabled by default: server runs standalone without peer workload exchange.')}
                    </Text>
                  )}
                </Card>
              </Section>
            ) : null}

            <Section title={t('Infrastructure Resource Pool')}>
              <Card>
                <Text style={styles.note}>
                  {t('Aggregate values are informational. Workloads cannot combine RAM or CPU cores across independent servers.')}
                </Text>
                <View style={styles.kpiGrid}>
                  <View style={styles.kpiItem}>
                    <Text style={styles.kpiLabel}>{t('Hardware CPU')}</Text>
                    <Text style={styles.kpiValue}>{fmtCpu(poolQ.data.totalPhysicalCpuMillicores)}</Text>
                  </View>
                  <View style={styles.kpiItem}>
                    <Text style={styles.kpiLabel}>{t('Eligible CPU')}</Text>
                    <Text style={styles.kpiValue}>{fmtCpu(poolQ.data.totalEligibleCpuMillicores)}</Text>
                  </View>
                  <View style={styles.kpiItem}>
                    <Text style={styles.kpiLabel}>{t('Installed RAM')}</Text>
                    <Text style={styles.kpiValue}>{fmtBytes(poolQ.data.totalInstalledMemoryBytes)}</Text>
                  </View>
                  <View style={styles.kpiItem}>
                    <Text style={styles.kpiLabel}>{t('Eligible RAM')}</Text>
                    <Text style={styles.kpiValue}>{fmtBytes(poolQ.data.totalEligibleMemoryBytes)}</Text>
                  </View>
                </View>
                <View style={styles.statusRow}>
                  <StatusPill label={t('Online: {n}', { n: poolQ.data.onlineNodeCount })} tone="success" />
                  <StatusPill label={t('Contributing: {n}', { n: poolQ.data.contributingNodeCount })} tone="info" />
                  <StatusPill label={t('Protected: {n}', { n: poolQ.data.protectedNodeCount })} tone="warning" />
                </View>
              </Card>
            </Section>

            <Section title={t('Nodes')}>
              {poolQ.data.nodes.map((node) => (
                <Card key={node.installationId} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>
                      {node.serverName} {node.isLocal ? `(${t('Local')})` : ''}
                    </Text>
                    <StatusPill label={node.protectionState} tone={protectionTone(node.protectionState)} />
                  </View>
                  <Text style={styles.metaText}>
                    {t('State')}: {node.connectionState} · {t('Eligible')}: {fmtCpu(node.capacity?.eligibleCpuMillicores)} / {fmtBytes(node.capacity?.eligibleMemoryBytes)}
                  </Text>
                </Card>
              ))}
            </Section>
          </>
        ) : null}

        {tab === 'nodes' && poolQ.data ? (
          <Section title={t('Node Hardware & Capabilities')}>
            {poolQ.data.nodes.map((node) => (
              <Card key={node.installationId} style={styles.cardGap}>
                <Text style={styles.cardTitle}>{node.serverName}</Text>
                {node.inventory ? (
                  <>
                    <Text style={styles.metaText}>
                      {node.inventory.osName} · {node.inventory.kernelVersion} ({node.inventory.arch})
                    </Text>
                    <Text style={styles.metaText}>
                      {t('CPU')}: {node.inventory.cpu.model} · {fmtCpu(node.inventory.cpu.effectiveMillicores)}
                    </Text>
                    <Text style={styles.metaText}>
                      {t('Available RAM')}: {fmtBytes(node.inventory.memory.availableBytes)} / {fmtBytes(node.inventory.memory.totalBytes)}
                    </Text>
                    <Text style={styles.metaText}>
                      {t('cgroups')}: {node.inventory.capabilities.cgroupsVersion} ({node.inventory.capabilities.cgroupHierarchy})
                    </Text>
                  </>
                ) : (
                  <Text style={styles.metaText}>{t('Hardware inventory unavailable')}</Text>
                )}
              </Card>
            ))}
          </Section>
        ) : null}

        {tab === 'policies' ? (
          <Section title={t('Contribution Policy — {name}', { name: targetName })}>
            {!can('compute:policy:read') ? (
              <EmptyState title={t('Access restricted')} description={t('Permission compute:policy:read is required on this server.')} />
            ) : policy ? (
              <Card>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{t('Enable Contribution')}</Text>
                  <Switch value={enabled} onValueChange={setEnabled} disabled={!canManagePolicy || policy.emergencyStopActive} />
                </View>
                <Text style={styles.metaText}>
                  {t('Policy Revision')}: {policy.policyRevision} · {t('Verified Applied')}: {policy.enforcementStatus.verified ? t('Yes') : t('No')}
                </Text>
                <TextField label={t('Max CPU (millicores)')} value={maxCpuStr} onChangeText={setMaxCpuStr} keyboardType="numeric" />
                <TextField label={t('Max Memory (MiB)')} value={maxMemMibStr} onChangeText={setMaxMemMibStr} keyboardType="numeric" />
                <TextField label={t('Min CPU Headroom (%)')} value={headroomStr} onChangeText={setHeadroomStr} keyboardType="numeric" />
                <TextField
                  label={t('Critical Production Services (comma-separated systemd units)')}
                  value={criticalServices}
                  onChangeText={setCriticalServices}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={canManagePolicy}
                />
                {policyMsg ? <Text style={styles.note}>{policyMsg}</Text> : null}
                {canManagePolicy ? (
                  <Button
                    label={updatePolicyMut.isPending ? t('Applying...') : t('Save & Verify Enforcement')}
                    onPress={() => {
                      setPolicyMsg(null);
                      updatePolicyMut.mutate(
                        {
                          enabled,
                          mode: enabled ? (policy.mode === 'disabled' ? 'dynamic' : policy.mode) : 'disabled',
                          maxCpuMillicores: Number(maxCpuStr) || 1000,
                          maxMemoryBytes: (Number(maxMemMibStr) || 512) * 1024 * 1024,
                          minCpuHeadroomPct: Number(headroomStr) || 25,
                          criticalServices: criticalServices.split(',').map((unit) => unit.trim()).filter(Boolean),
                        },
                        {
                          onSuccess: (u) => setPolicyMsg(t('Saved revision {rev} (verified={ok})', { rev: u.policyRevision, ok: String(u.enforcementStatus.verified) })),
                          onError: (e) => setPolicyMsg(e instanceof Error ? e.message : t('Failed to save policy')),
                        },
                      );
                    }}
                  />
                ) : null}
              </Card>
            ) : null}
          </Section>
        ) : null}

        {tab === 'protection' ? (
          <Section title={t('Production Protection — {name}', { name: targetName })}>
            {!isRemotePeer && me && hasPermission(me, 'server:read') ? <ResourceManagerPanel key={serverId} serverId={serverId} editable={hasPermission(me, 'server:manage')} /> : null}
            {protQ.data ? (
              <Card>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{t('Protection State')}</Text>
                  <StatusPill label={protQ.data.state} tone={protectionTone(protQ.data.state)} />
                </View>
                <Text style={styles.metaText}>
                  {t('Prod CPU')}: {protQ.data.productionCpuPct ?? '—'}% · {t('Shared CPU')}: {fmtCpu(protQ.data.sharedCpuMillicores)}
                </Text>
                <Text style={styles.metaText}>
                  {t('PSI (CPU/Mem/IO)')}: {protQ.data.cpuPressureAvg10 ?? '—'}% / {protQ.data.memoryPressureAvg10 ?? '—'}% / {protQ.data.ioPressureAvg10 ?? '—'}%
                </Text>
                <View style={styles.btnGap}>
                  {canEmergencyStop ? (
                    <Button label={t('Emergency Stop')} variant="danger" onPress={() => setConfirmStop(true)} />
                  ) : null}
                  {protQ.data.emergencyStopActive ? (
                    <Button label={t('Resume Contribution')} variant="secondary" onPress={() => clearStopMut.mutate()} />
                  ) : null}
                </View>
              </Card>
            ) : (
              <EmptyState title={t('Protection status unavailable')} description={t('Check compute:protection:read permission.')} />
            )}
          </Section>
        ) : null}

        {tab === 'allocations' ? (
          <Section title={t('Reservations & Allocations — {name}', { name: targetName })}>
            {(reservationsQ.data ?? []).length === 0 ? (
              <EmptyState title={t('No active reservations')} description={t('Bounded diagnostic allocations appear here.')} />
            ) : (
              (reservationsQ.data ?? []).map((r) => {
                const source = r.requestingServerName ?? r.requestingInstallationId.slice(0, 8);
                const destination = r.destinationServerName ?? r.destinationInstallationId.slice(0, 8);
                const local = r.requestingInstallationId === r.destinationInstallationId;
                return (
                  <Card key={r.id} style={styles.cardGap}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{r.workloadCategory} ({r.runtime})</Text>
                      <StatusPill label={r.state} tone={r.state === 'active' || r.state === 'accepted' ? 'info' : 'neutral'} />
                    </View>
                    {r.route && (
                      <Text style={styles.metaText}>{formatRoleLabel(r.route.requesterRole)} → {formatRoleLabel(r.route.destinationRole)}</Text>
                    )}
                    <Text style={styles.metaText}>
                      {r.route?.inferred ? t('Inferred CI route') : local ? `${t('Local')} · ${destination}` : `${source} → ${destination}`}
                    </Text>
                    <Text style={styles.metaText}>
                      {fmtCpu(r.cpuMillicores)} · {fmtBytes(r.memoryBytes)}
                    </Text>
                    {(r.state === 'accepted' || r.state === 'active' || r.state === 'reconciling') ? (
                      <Button label={t('Release / Cancel')} variant="secondary" onPress={() => releaseMut.mutate(r.id)} />
                    ) : r.completion ? (
                      <View style={styles.statusRow}>
                        <StatusPill label={t('Completed')} tone="success" />
                        {r.completion === 'reservation' && <Text style={styles.metaText}>{t('Reservation only')}</Text>}
                      </View>
                    ) : null}
                  </Card>
                );
              })
            )}
          </Section>
        ) : null}

        {tab === 'diagnostics' ? (
          <Section title={t('Bounded Diagnostics — {name}', { name: targetName })}>
            {canDiag ? (
              <Card style={styles.cardGap}>
                <Text style={styles.cardTitle}>{t('Select Bounded Test')}</Text>
                <View style={styles.statusRow}>
                  {DIAGNOSTIC_TEMPLATES.map((tpl) => (
                    <Pressable
                      key={tpl}
                      onPress={() => setSelectedTpl(tpl)}
                      style={[styles.chip, selectedTpl === tpl && styles.chipActive]}
                    >
                      <Text style={styles.chipText}>{tpl}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextField label={t('CPU Budget (millicores)')} value={cpuBudget} onChangeText={setCpuBudget} keyboardType="numeric" />
                <TextField label={t('Max Duration (seconds)')} value={duration} onChangeText={setDuration} keyboardType="numeric" />
                {isProd ? (
                  <Switch
                    label={t('I confirm executing this bounded diagnostic on a production-designated server ({name}).', { name: targetName })}
                    value={confirmProd}
                    onValueChange={(on) => setApproval(on ? diagnostic : null)}
                    disabled={runDiagMut.isPending}
                  />
                ) : null}
                {runDiagMut.isError ? <Text style={styles.note}>{runDiagMut.error.message || t('Diagnostic execution failed')}</Text> : null}
                <Button
                  label={runDiagMut.isPending ? t('Running...') : t('Run Diagnostic')}
                  disabled={!validBudget || runDiagMut.isPending || (isProd && !confirmProd)}
                  onPress={() => {
                    if (!validBudget || runDiagMut.isPending || (isProd && !confirmProd)) return;
                    setApproval(null);
                    runDiagMut.mutate({ ...diagnostic.input, confirmProductionExecution: confirmProd });
                  }}
                />
              </Card>
            ) : null}

            {(diagQ.data ?? []).map((run) => (
              <Card key={run.id} style={styles.cardGap}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{run.template}</Text>
                  <StatusPill label={run.status} tone={run.status === 'passed' ? 'success' : run.status === 'running' ? 'info' : 'danger'} />
                </View>
                <Text style={styles.metaText}>
                  {t('Cleanup')}: {run.cleanupStatus} · {fmtCpu(run.requestedCpuMillicores)} · {fmtBytes(run.requestedMemoryBytes)}
                </Text>
                {run.status !== 'passed' && run.errorMessage ? <Text style={styles.note}>{run.errorMessage}</Text> : null}
              </Card>
            ))}
          </Section>
        ) : null}

        {tab === 'activity' ? (
          <Section title={t('Compute Activity — {name}', { name: targetName })}>
            {(eventsQ.data ?? []).length === 0 ? (
              <EmptyState title={t('No events yet')} description={t('Policy and protection events appear here.')} />
            ) : (
              (eventsQ.data ?? []).map((ev) => (
                <Card key={ev.id} style={styles.cardGap}>
                  <Text style={styles.cardTitle}>{ev.kind}</Text>
                  <Text style={styles.metaText}>{ev.detail}</Text>
                </Card>
              ))
            )}
          </Section>
        ) : null}

        {tab === 'workloads' ? (
          <Section title={t('Workloads & Batches — {name}', { name: targetName })}>
            {(pullsQ.data?.pulls ?? []).map((p) => (
              <Card key={`${p.digest}-${p.startedAt}`} style={styles.cardGap}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{p.repository}</Text>
                  <StatusPill label={p.state} tone={p.state === 'ready' ? 'success' : p.state === 'failed' ? 'danger' : 'info'} />
                </View>
                <Text style={styles.metaText}>
                  {p.source} {p.sizeBytes ? `· ${fmtBytes(p.bytesDownloaded)} / ${fmtBytes(p.sizeBytes)}` : ''}
                </Text>
              </Card>
            ))}
            {(batchesQ.data ?? []).map((b) => (
              <Card key={b.id} style={styles.cardGap}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{b.name}</Text>
                  <StatusPill label={b.status} tone={b.status === 'completed' ? 'success' : b.status === 'running' ? 'info' : 'warning'} />
                </View>
                <Text style={styles.metaText}>
                  {t('Total')}: {b.totalTasks} · {t('Done')}: {b.completedTasks} · {t('Remote')}: {b.remoteTasks}
                </Text>
              </Card>
            ))}
            {(workloadsQ.data ?? []).length === 0 ? (
              <EmptyState title={t('No cooperative workloads')} description={t('Submitted general-purpose workloads and batch tasks appear here.')} />
            ) : (
              (workloadsQ.data ?? []).map((w) => (
                <Card key={w.id} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{w.name}</Text>
                    <StatusPill label={w.state} tone={w.state === 'completed' ? 'success' : w.state === 'running' ? 'info' : w.state === 'failed' || w.state === 'outcome_unknown' ? 'danger' : 'warning'} />
                  </View>
                  <Text style={styles.metaText}>
                    {w.category} · {w.executionServerName ?? t('Queued')} · {fmtCpu(w.cpuMillicores)} · {fmtBytes(w.memoryBytes)}
                  </Text>
                  {canCancelWl && !['completed', 'failed', 'cancelled'].includes(w.state) ? (
                    <Button label={t('Cancel')} variant="secondary" onPress={() => cancelWlMut.mutate(w.id)} />
                  ) : null}
                </Card>
              ))
            )}
          </Section>
        ) : null}

        {tab === 'cooperation' && coopQ.data ? (
          <Section title={t('Peer Assistance — {name}', { name: targetName })}>
            <Card style={styles.cardGap}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>
                  {t('Sharing')}: {coopQ.data.resourceSharingEnabled ? t('ON') : t('OFF')} · {coopQ.data.overload.state}
                </Text>
                <Button label={t('Rebalance')} variant="secondary" onPress={() => rebalanceMut.mutate()} />
              </View>
              <Text style={styles.metaText}>
                {t('Distributed')}: {coopQ.data.distributedEligiblePct ?? 0}% · {t('Transferred')}: {fmtBytes(coopQ.data.totalDataTransferredBytes ?? 0)}
              </Text>
              <Text style={styles.metaText}>
                {t('Offloaded')}: {coopQ.data.totalTasksOffloaded} · {t('Executed for Peers')}: {coopQ.data.totalTasksExecutedForPeers}
              </Text>
            </Card>
            {(coopQ.data.peerNetworkMetrics ?? []).map((m) => (
              <Card key={m.peerInstallationId} style={styles.cardGap}>
                <Text style={styles.cardTitle}>{m.displayName} ({m.connectionClass.toUpperCase()})</Text>
                <Text style={styles.metaText}>
                  RTT: {m.rttMs ?? '—'} ms · Loss: {m.packetLossPct ?? '—'}% · {m.throughputBytesPerSec != null ? `${((m.throughputBytesPerSec * 8) / 1e6).toFixed(1)} Mbps` : '—'} ({m.networkConfidence})
                </Text>
              </Card>
            ))}
            {coopQ.data.sessions.map((s) => (
              <Card key={s.id} style={styles.cardGap}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{s.role.toUpperCase()} — {s.remoteServerName ?? s.remoteInstallationId}</Text>
                  <StatusPill label={s.state} tone={s.state === 'active' ? 'success' : 'neutral'} />
                </View>
                <Text style={styles.metaText}>
                  {t('Tasks')}: {s.tasksCompleted}/{s.tasksTransferred} · {t('Reclaimed')}: {s.reclamationEvents}
                </Text>
              </Card>
            ))}
          </Section>
        ) : null}

        {tab === 'scheduler' && schedQ.data ? (
          <Section title={t('Cooperative Scheduler — {name}', { name: targetName })}>
            <Card style={styles.cardGap}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{t('Master Resource Sharing')}</Text>
                <Switch
                  value={schedQ.data.resourceSharingEnabled}
                  disabled={!canManageSched || toggleSharingMut.isPending}
                  onValueChange={changeSharing}
                />
              </View>
              {sharingRevision}
              <Text style={styles.metaText}>
                {t('Min Expected Gain')}: {schedQ.data.minEstimatedImprovementPct ?? 10}% / {schedQ.data.minEstimatedBenefitMs} ms
              </Text>
              <Text style={styles.cardTitle}>{t('Scheduling Mode')}: {schedQ.data.mode}</Text>
              <View style={styles.statusRow}>
                {SCHED_MODES.map((m) => (
                  <Pressable
                    key={m}
                    disabled={!canManageSched}
                    onPress={() => updateSchedMut.mutate({ mode: m })}
                    style={[styles.chip, schedQ.data?.mode === m && styles.chipActive]}
                  >
                    <Text style={styles.chipText}>{m}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.btnGap}>
                <Switch
                  label={t('Enable Automatic Cooperative Scheduling')}
                  value={Boolean(schedQ.data.automaticSchedulingEnabled)}
                  disabled={!canManageSched}
                  onValueChange={(v) => updateSchedMut.mutate({ automaticSchedulingEnabled: v })}
                />
                <Switch
                  label={t('Enable Peer Consumption')}
                  value={schedQ.data.consumptionEnabled}
                  disabled={!canManageSched}
                  onValueChange={(v) => updateSchedMut.mutate({ consumptionEnabled: v })}
                />
                <Switch
                  label={t('Enable Overload Assistance')}
                  value={schedQ.data.assistanceEnabled}
                  disabled={!canManageSched}
                  onValueChange={(v) => updateSchedMut.mutate({ assistanceEnabled: v })}
                />
                <Switch
                  label={t('Enable Work Stealing')}
                  value={schedQ.data.workStealingEnabled}
                  disabled={!canManageSched}
                  onValueChange={(v) => updateSchedMut.mutate({ workStealingEnabled: v })}
                />
                <Switch
                  label={t('Enable Workload Partitioning')}
                  value={schedQ.data.partitioningEnabled}
                  disabled={!canManageSched}
                  onValueChange={(v) => updateSchedMut.mutate({ partitioningEnabled: v })}
                />
                <Switch
                  label={t('Enable Service Replication')}
                  value={schedQ.data.serviceReplicationEnabled}
                  disabled={!canManageSched}
                  onValueChange={(v) => updateSchedMut.mutate({ serviceReplicationEnabled: v })}
                />
                <Switch
                  label={t('Enable Service Load Balancing')}
                  value={schedQ.data.serviceLoadBalancingEnabled}
                  disabled={!canManageSched}
                  onValueChange={(v) => updateSchedMut.mutate({ serviceLoadBalancingEnabled: v })}
                />
                <Switch
                  label={t('Enable Restart-Based Workload Relocation')}
                  value={Boolean(schedQ.data.migrationEnabled)}
                  disabled={!canManageSched}
                  onValueChange={(v) => updateSchedMut.mutate({ migrationEnabled: v })}
                />
              </View>
            </Card>
          </Section>
        ) : null}

        {tab === 'planner' ? (
          <Section title={t('Workload Planner & Comparison — {name}', { name: targetName })}>
            {compQ.data ? (
              <Card style={styles.cardGap}>
                <Text style={styles.cardTitle}>{t('Measured Performance Comparison')}</Text>
                <Text style={styles.metaText}>
                  {t('Local (avg)')}: {compQ.data.avgMeasuredLocalMs ?? '—'} ms · {t('Distributed (avg)')}: {compQ.data.avgMeasuredDistributedMs ?? '—'} ms · {t('Retained Local')}: {compQ.data.retainedLocalInefficientCount}
                </Text>
                <Text style={styles.metaText}>
                  {t('Transferred')}: {fmtBytes(compQ.data.totalTransferredBytes)} · {t('Counterfactual Local Est')}: {compQ.data.avgEstimatedLocalBaselineMs ?? '—'} ms
                </Text>
              </Card>
            ) : null}
            {(plansQ.data ?? []).length === 0 ? (
              <EmptyState title={t('No split workload plans yet')} description={t('Logical workload plans, partitions, and verified aggregations appear here.')} />
            ) : (
              (plansQ.data ?? []).map((p) => (
                <Card key={p.id} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{p.name}</Text>
                    <StatusPill label={`${p.chosenPlan} (${p.state})`} tone={p.state === 'completed' ? 'success' : p.state === 'running' ? 'info' : 'warning'} />
                  </View>
                  <Text style={styles.metaText}>
                    {p.adapterId ?? 'custom'} · {p.executionMode === 'local_isolated' ? t('Local') : p.executionMode === 'distributed_isolated' ? t('Remote') : p.executionMode ?? '—'} · {t('Partitions')}: {p.partitionCount} · {t('Transferred')}: {fmtBytes(p.totalTransferredBytes)} · {p.actualDurationMs ?? '—'} ms
                  </Text>
                  {(p.state === 'running' || p.state === 'planned' || p.state === 'aggregating') && canManageSched ? (
                    <View style={styles.statusRow}>
                      <Button label={t('Cancel Plan')} variant="secondary" onPress={() => cancelPlanMut.mutate(p.id)} />
                    </View>
                  ) : null}
                </Card>
              ))
            )}
          </Section>
        ) : null}

        {tab === 'services' ? (
          <Section title={t('Replicated Services — {name}', { name: targetName })}>
            {(servicesQ.data ?? []).length === 0 ? (
              <EmptyState title={t('No replicable services registered')} description={t('Register stateless HTTP services from Web Compute to manage remote replicas.')} />
            ) : (
              (servicesQ.data ?? []).map((s) => (
                <Card key={s.id} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{s.name} (:{s.servicePort})</Text>
                    <StatusPill label={`${s.healthyReplicaCount}/${s.activeReplicaCount} healthy`} tone={s.healthyReplicaCount > 0 ? 'success' : 'warning'} />
                  </View>
                  <Text style={styles.metaText}>
                    {s.routingStrategy} · {t('Draining')}: {s.drainingReplicaCount} · {t('Requests')}: {s.totalRoutedRequests} · {s.avgResponseLatencyMs ?? '—'} ms
                  </Text>
                  <View style={styles.statusRow}>
                    <Button label={t('Drain Remote')} variant="secondary" onPress={() => scaleSvcMut.mutate({ id: s.id, input: { desiredRemoteReplicas: 0, drainAction: 'drain' } })} />
                  </View>
                </Card>
              ))
            )}
          </Section>
        ) : null}

        {tab === 'migrations' ? (
          <Section title={t('Workload Migrations — {name}', { name: targetName })}>
            {(migrationsQ.data ?? []).length === 0 ? (
              <EmptyState title={t('No workload migrations recorded')} description={t('Verified restart-based relocation compatibility runs and transfers appear here. Checkpoint and VM migration remain disabled.')} />
            ) : (
              (migrationsQ.data ?? []).map((m) => (
                <Card key={m.id} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{m.strategy}</Text>
                    <StatusPill label={m.state} tone={m.state === 'completed' ? 'success' : m.state === 'failed' || m.state === 'rolled_back' ? 'danger' : 'info'} />
                  </View>
                  <Text style={styles.metaText}>
                    {m.sourceInstallationId.slice(0, 8)} → {m.destinationInstallationId.slice(0, 8)} · {m.targetKind} · {fmtBytes(m.stateBytesTransferred)}
                  </Text>
                  {m.error || m.reason ? <Text style={styles.metaText}>{m.error ?? m.reason}</Text> : null}
                  {['planned', 'preflight_passed', 'reserving', 'transferring', 'verifying_destination'].includes(m.state) ? (
                    <View style={styles.statusRow}>
                      <Button label={t('Cancel Migration')} variant="secondary" onPress={() => cancelMigMut.mutate(m.id)} />
                    </View>
                  ) : null}
                </Card>
              ))
            )}
          </Section>
        ) : null}
      </ScrollView>

      <ConfirmSheet
        visible={confirmStop}
        title={t('Activate Emergency Stop')}
        message={t('Stop Compute contribution and terminate active shared diagnostic workloads on {name}?', { name: targetName })}
        confirmLabel={t('Stop Compute')}
        danger
        loading={stopMut.isPending}
        onCancel={() => setConfirmStop(false)}
        onConfirm={() => {
          stopMut.mutate('Mobile emergency stop activated', { onSuccess: () => setConfirmStop(false) });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.app },
  tabRow: { borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.panel },
  tabRowContent: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: spacing.xs },
  tabBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 1, borderColor: 'transparent' },
  tabBtnActive: { backgroundColor: colors.navPill, borderColor: colors.blue },
  tabText: { color: colors.ink2, fontSize: 12.5, fontWeight: '600' },
  tabTextActive: { color: colors.brand2 },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  cardGap: { marginBottom: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  cardTitle: { color: colors.white, fontSize: 14, fontWeight: '700' },
  metaText: { color: colors.ink2, fontSize: 12.5, marginTop: 4 },
  note: { color: colors.brand2, fontSize: 12, marginBottom: spacing.sm },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.xs },
  kpiItem: { width: '47%', backgroundColor: colors.panel2, padding: spacing.sm, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.line },
  kpiLabel: { color: colors.ink2, fontSize: 11.5 },
  kpiValue: { color: colors.white, fontSize: 14, fontWeight: '700', marginTop: 2 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.xs },
  btnGap: { gap: spacing.xs, marginTop: spacing.sm },
  chip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.panel2 },
  chipActive: { borderColor: colors.brand2, backgroundColor: colors.navPill },
  chipText: { color: colors.ink, fontSize: 11 },
});
