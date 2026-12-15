// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ComputeSchedulerConfigView, ComputeSchedulingMode } from '@servix/types';
import { useState } from 'react';
import { useServerApi } from '@/lib/use-server-api';
import { useMe } from '@/features/profile/api/queries';
import { t, tk } from '@/lib/i18n';
import { useToggleResourceSharing } from '../api/actions/use-toggle-sharing';
import { useTriggerComputeRebalance } from '../api/actions/use-trigger-rebalance';
import { useUpdateComputeScheduler } from '../api/actions/use-update-scheduler';
import { useComputeOverload, useComputeSchedulerConfig } from '../api/queries';
import { ComputeHeader } from './compute-header';

const MODES: { id: ComputeSchedulingMode; labelKey: string }[] = [
  { id: 'disabled', labelKey: tk('Disabled') },
  { id: 'manual', labelKey: tk('Manual Selection') },
  { id: 'automatic_assistance', labelKey: tk('Automatic Overload Assistance') },
  { id: 'balanced_execution', labelKey: tk('Balanced Cooperative Execution') },
  { id: 'local_preferred', labelKey: tk('Local Preferred with Spillover') },
];

export function ComputeSchedulerView() {
  const { can } = useServerApi();
  const me = useMe().data;
  const canManage = me?.permissions.includes('compute:scheduler:manage') && can('compute:scheduler:manage');
  const cfgQ = useComputeSchedulerConfig();
  const overloadQ = useComputeOverload();
  const updateMut = useUpdateComputeScheduler();
  const toggleMut = useToggleResourceSharing();
  const rebalanceMut = useTriggerComputeRebalance();
  const [draft, setDraft] = useState<Partial<ComputeSchedulerConfigView>>({});
  const [err, setErr] = useState<string | null>(null);

  const cfg = cfgQ.data ? { ...cfgQ.data, ...draft } : null;
  const overload = overloadQ.data;

  const save = () => {
    if (!cfg) return;
    setErr(null);
    updateMut.mutate(
      {
        mode: cfg.mode,
        automaticSchedulingEnabled: cfg.automaticSchedulingEnabled,
        consumptionEnabled: cfg.consumptionEnabled,
        assistanceEnabled: cfg.assistanceEnabled,
        workStealingEnabled: cfg.workStealingEnabled,
        partitioningEnabled: cfg.partitioningEnabled,
        serviceReplicationEnabled: cfg.serviceReplicationEnabled,
        serviceLoadBalancingEnabled: cfg.serviceLoadBalancingEnabled,
        migrationEnabled: cfg.migrationEnabled,
        routingBackend: cfg.routingBackend,
        speculativeExecutionEnabled: cfg.speculativeExecutionEnabled,
        maxPartitionsPerWorkload: cfg.maxPartitionsPerWorkload,
        minPartitionDurationMs: cfg.minPartitionDurationMs,
        maxTransferOverheadPct: cfg.maxTransferOverheadPct,
        stragglerSlowdownRatio: cfg.stragglerSlowdownRatio,
        cpuOverloadThresholdPct: cfg.cpuOverloadThresholdPct,
        memoryOverloadThresholdMb: cfg.memoryOverloadThresholdMb,
        cpuPsiOverloadThreshold: cfg.cpuPsiOverloadThreshold,
        queueBacklogThreshold: cfg.queueBacklogThreshold,
        queueWaitThresholdSec: cfg.queueWaitThresholdSec,
        ioPsiOverloadThreshold: cfg.ioPsiOverloadThreshold,
        diskLatencyThresholdMs: cfg.diskLatencyThresholdMs,
        networkUtilizationThresholdPct: cfg.networkUtilizationThresholdPct,
        minStorageFreePct: cfg.minStorageFreePct,
        sustainedSampleCount: cfg.sustainedSampleCount,
        cooldownSec: cfg.cooldownSec,
        recoveryHysteresisSec: cfg.recoveryHysteresisSec,
        maxInboundPerPeer: cfg.maxInboundPerPeer,
        minEstimatedBenefitMs: cfg.minEstimatedBenefitMs,
        minEstimatedImprovementPct: cfg.minEstimatedImprovementPct,
      },
      {
        onSuccess: () => setDraft({}),
        onError: (e) => setErr(e instanceof Error ? e.message : t('Failed to save scheduler policy')),
      },
    );
  };

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Cooperative Scheduler & Overload Detector')}
        subtitle={t('Configure automatic assistance modes, overload hysteresis thresholds, and safe pending-task work stealing. Consumption and contribution remain independent opt-in controls.')}
      />

      {cfg && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <div className="flex flex-wrap items-center justify-between gap-[0.65rem]">
            <div>
              <h2 className="text-[0.95rem] font-semibold text-white">{t('Master Resource Sharing Switch')}</h2>
              <p className="text-[0.78rem] text-ink-2">
                {t('Desired')} #{cfg.configRevision} · {t('Applied Revision')}{' '}
                {cfg.appliedSharingRevision == null ? '—' : `#${cfg.appliedSharingRevision}`}
              </p>
              <p className="text-[0.78rem] text-ink-2">
                {cfg.sharingCleanupPending || cfg.appliedSharingRevision !== cfg.configRevision
                  ? <span className="text-amber">{cfg.sharingCleanupPending ? t('Cleanup') : t('Sharing')} · {t('Pending')}</span>
                  : cfg.resourceSharingEnabled
                  ? t('Resource Sharing is ON: incoming & outgoing cooperative execution follow per-peer policies and network-aware benefit gates.')
                  : t('Resource Sharing is OFF (default): this server operates independently; remote workloads and capacity advertisements are disabled.')}
              </p>
            </div>
            {canManage && (
              <div className="flex flex-wrap gap-[0.5rem]">
                <button
                  type="button"
                  disabled={toggleMut.isPending}
                  onClick={() => toggleMut.mutate({ resourceSharingEnabled: !cfg.resourceSharingEnabled, drainAction: 'drain' })}
                  className={`rounded-[0.4rem] px-[0.85rem] py-[0.4rem] text-[0.8rem] font-semibold text-white disabled:opacity-50 ${
                    cfg.resourceSharingEnabled ? 'bg-amber hover:bg-amber/90' : 'bg-brand hover:bg-brand/90'
                  }`}
                >
                  {cfg.resourceSharingEnabled ? t('Disable (Graceful Drain)') : t('Enable Resource Sharing')}
                </button>
                {cfg.resourceSharingEnabled && (
                  <button
                    type="button"
                    disabled={toggleMut.isPending}
                    onClick={() => toggleMut.mutate({ resourceSharingEnabled: false, drainAction: 'reclaim' })}
                    className="rounded-[0.4rem] border border-red/50 bg-red/15 px-[0.85rem] py-[0.4rem] text-[0.8rem] font-semibold text-red hover:bg-red/25 disabled:opacity-50"
                  >
                    {t('Disable & Reclaim Now')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {overload && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
            <div>
              <h2 className="text-[0.95rem] font-semibold text-white">{t('Autonomous Multi-Resource Overload Detector')}</h2>
              <p className="text-[0.78rem] text-ink-2">
                {t('State')}: <strong className="uppercase text-brand-2">{overload.state}</strong> · {t('Hits')}: {overload.sustainedHits}/{overload.requiredSamples} · {t('Eligible for offload')}: {overload.eligibleForOffloadCount}
                {overload.overloadDimensions?.length ? ` · ${t('Dimensions')}: ${overload.overloadDimensions.join(', ')}` : ''}
              </p>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => rebalanceMut.mutate()}
                disabled={rebalanceMut.isPending}
                className="rounded-[0.4rem] border border-line-strong bg-field px-[0.75rem] py-[0.35rem] text-[0.78rem] text-ink hover:text-white"
              >
                {t('Run Scheduler Cycle')}
              </button>
            )}
          </div>
          {overload.overloadReasons.length > 0 && (
            <ul className="mt-[0.5rem] list-disc pl-[1.2rem] text-[0.78rem] text-amber">
              {overload.overloadReasons.map((r) => <li key={r}>{r}</li>)}
            </ul>
          )}
        </div>
      )}

      {cfg && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Scheduling Policy & Thresholds')}</h2>
          <div className="mt-[0.75rem] grid grid-cols-1 gap-[0.7rem] sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-[0.78rem] text-ink-2">
              {t('Scheduling Mode')}
              <select
                value={cfg.mode}
                disabled={!canManage}
                onChange={(e) => setDraft({ ...draft, mode: e.target.value as ComputeSchedulingMode })}
                className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
              >
                {MODES.map((m) => <option key={m.id} value={m.id}>{t(m.labelKey)}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-[0.5rem] pt-[1.2rem] text-[0.82rem] text-white">
              <input type="checkbox" disabled={!canManage} checked={cfg.automaticSchedulingEnabled} onChange={(e) => setDraft({ ...draft, automaticSchedulingEnabled: e.target.checked })} />
              {t('Enable Automatic Cooperative Scheduling')}
            </label>
            <label className="flex items-center gap-[0.5rem] pt-[1.2rem] text-[0.82rem] text-white">
              <input type="checkbox" disabled={!canManage} checked={cfg.consumptionEnabled} onChange={(e) => setDraft({ ...draft, consumptionEnabled: e.target.checked })} />
              {t('Enable Peer Resource Consumption')}
            </label>
            <label className="flex items-center gap-[0.5rem] pt-[1.2rem] text-[0.82rem] text-white">
              <input type="checkbox" disabled={!canManage} checked={cfg.assistanceEnabled} onChange={(e) => setDraft({ ...draft, assistanceEnabled: e.target.checked })} />
              {t('Enable Automatic Overload Assistance')}
            </label>
            <label className="flex items-center gap-[0.5rem] text-[0.82rem] text-white">
              <input type="checkbox" disabled={!canManage} checked={cfg.workStealingEnabled} onChange={(e) => setDraft({ ...draft, workStealingEnabled: e.target.checked })} />
              {t('Enable Safe Pending-Task Work Stealing')}
            </label>
            <label className="flex items-center gap-[0.5rem] text-[0.82rem] text-white">
              <input type="checkbox" disabled={!canManage} checked={cfg.partitioningEnabled} onChange={(e) => setDraft({ ...draft, partitioningEnabled: e.target.checked })} />
              {t('Enable Automatic Workload Partitioning')}
            </label>
            <label className="flex items-center gap-[0.5rem] text-[0.82rem] text-white">
              <input type="checkbox" disabled={!canManage} checked={cfg.serviceReplicationEnabled} onChange={(e) => setDraft({ ...draft, serviceReplicationEnabled: e.target.checked })} />
              {t('Enable Stateless Service Replication')}
            </label>
            <label className="flex items-center gap-[0.5rem] text-[0.82rem] text-white">
              <input type="checkbox" disabled={!canManage} checked={cfg.serviceLoadBalancingEnabled} onChange={(e) => setDraft({ ...draft, serviceLoadBalancingEnabled: e.target.checked })} />
              {t('Enable Cooperative Load Balancing')}
            </label>
            <label className="flex items-center gap-[0.5rem] text-[0.82rem] text-white">
              <input type="checkbox" disabled={!canManage} checked={cfg.migrationEnabled} onChange={(e) => setDraft({ ...draft, migrationEnabled: e.target.checked })} />
              {t('Enable Supported Workload Relocation / Migration')}
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('L7 Routing Backend')}
              <select
                value={cfg.routingBackend}
                disabled={!canManage}
                onChange={(e) => setDraft({ ...draft, routingBackend: e.target.value as 'servix_l7_builtin' | 'haproxy' })}
                className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
              >
                <option value="servix_l7_builtin">servix_l7_builtin</option>
                <option value="haproxy">haproxy</option>
              </select>
            </label>
            <label className="flex items-center gap-[0.5rem] text-[0.82rem] text-white">
              <input type="checkbox" disabled={!canManage} checked={cfg.speculativeExecutionEnabled} onChange={(e) => setDraft({ ...draft, speculativeExecutionEnabled: e.target.checked })} />
              {t('Allow Speculative Straggler Retries (Idempotent Only)')}
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Max Partitions / Workload')}
              <input type="number" disabled={!canManage} min={1} max={256} value={cfg.maxPartitionsPerWorkload} onChange={(e) => setDraft({ ...draft, maxPartitionsPerWorkload: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('CPU Overload Threshold (%)')}
              <input type="number" disabled={!canManage} min={10} max={99} value={cfg.cpuOverloadThresholdPct} onChange={(e) => setDraft({ ...draft, cpuOverloadThresholdPct: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Queue Backlog Threshold')}
              <input type="number" disabled={!canManage} min={1} max={1000} value={cfg.queueBacklogThreshold} onChange={(e) => setDraft({ ...draft, queueBacklogThreshold: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Sustained Samples Required')}
              <input type="number" disabled={!canManage} min={1} max={20} value={cfg.sustainedSampleCount} onChange={(e) => setDraft({ ...draft, sustainedSampleCount: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Max Inbound Workloads / Peer')}
              <input type="number" disabled={!canManage} min={1} max={64} value={cfg.maxInboundPerPeer} onChange={(e) => setDraft({ ...draft, maxInboundPerPeer: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Min Estimated Benefit (ms)')}
              <input type="number" disabled={!canManage} min={0} max={600000} value={cfg.minEstimatedBenefitMs} onChange={(e) => setDraft({ ...draft, minEstimatedBenefitMs: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Min Expected Improvement (%)')}
              <input type="number" disabled={!canManage} min={0} max={90} value={cfg.minEstimatedImprovementPct ?? 10} onChange={(e) => setDraft({ ...draft, minEstimatedImprovementPct: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('I/O PSI Overload (%)')}
              <input type="number" disabled={!canManage} min={1} max={100} value={cfg.ioPsiOverloadThreshold ?? 25} onChange={(e) => setDraft({ ...draft, ioPsiOverloadThreshold: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Disk Latency Overload (ms)')}
              <input type="number" disabled={!canManage} min={5} max={5000} value={cfg.diskLatencyThresholdMs ?? 50} onChange={(e) => setDraft({ ...draft, diskLatencyThresholdMs: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Network Saturation Cap (%)')}
              <input type="number" disabled={!canManage} min={10} max={99} value={cfg.networkUtilizationThresholdPct ?? 85} onChange={(e) => setDraft({ ...draft, networkUtilizationThresholdPct: Number(e.target.value) })} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
          </div>
          {err && <p className="mt-[0.5rem] text-[0.8rem] text-red">{err}</p>}
          {canManage && (
            <div className="mt-[0.8rem] flex items-center justify-between">
              <span className="text-[0.75rem] text-ink-3">{t('Revision')} #{cfg.configRevision}</span>
              <button
                type="button"
                onClick={save}
                disabled={updateMut.isPending}
                className="rounded-[0.45rem] bg-brand px-[1rem] py-[0.45rem] text-[0.82rem] font-semibold text-white hover:bg-brand/90 disabled:opacity-50"
              >
                {t('Save Scheduler Policy')}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
