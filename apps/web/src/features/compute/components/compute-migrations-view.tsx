// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ComputeMigrationDryRunView, ComputeMigrationStrategy } from '@servix/types';
import { useState } from 'react';
import { useServerApi } from '@/lib/use-server-api';
import { useMe } from '@/features/profile/api/queries';
import { t } from '@/lib/i18n';
import { useCancelMigration, useDryRunMigration, useExecuteMigration } from '../api/actions/use-phase5-actions';
import { useComputeMigrations, useComputePool, useComputeWorkloads } from '../api/queries';
import { formatBytes } from '../compute-format';
import { ComputeHeader } from './compute-header';

const STRATEGY_OPTIONS: Array<{ value: ComputeMigrationStrategy; supported: boolean; labelKey: string }> = [
  { value: 'restart_relocation', supported: true, labelKey: 'restart_relocation (Supported)' },
  { value: 'stopped_container_relocation', supported: false, labelKey: 'stopped_container_relocation (Unsupported in this release)' },
  { value: 'checkpoint_relocation', supported: false, labelKey: 'checkpoint_relocation — CRIU (Unsupported in this release)' },
  { value: 'kvm_vm_migration', supported: false, labelKey: 'kvm_vm_migration (Unsupported in this release)' },
];

export function ComputeMigrationsView() {
  const { can, isRemote } = useServerApi();
  const me = useMe().data;
  const canManage = me?.permissions.includes('compute:migrations:manage') && can('compute:migrations:manage');
  const migrationsQ = useComputeMigrations(50);
  const workloadsQ = useComputeWorkloads(50);
  const poolQ = useComputePool(!isRemote);

  const dryRunMut = useDryRunMigration();
  const execMut = useExecuteMigration();
  const cancelMut = useCancelMigration();

  const [workloadId, setWorkloadId] = useState('');
  const [destinationPeerId, setDestinationPeerId] = useState('');
  const [strategy, setStrategy] = useState<ComputeMigrationStrategy>('restart_relocation');
  const [stopSourceAfterSuccess, setStopSourceAfterSuccess] = useState(true);
  const [dryRunResult, setDryRunResult] = useState<ComputeMigrationDryRunView | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const peers = (poolQ.data?.nodes ?? []).filter((n) => !n.isLocal && Boolean(n.peerId));
  const migratableWorkloads = workloadsQ.data ?? [];

  const handleDryRun = () => {
    setErr(null);
    dryRunMut.mutate(
      {
        targetKind: 'workload',
        targetId: workloadId,
        destinationPeerId,
        strategy,
        live: false,
        stopSourceAfterSuccess,
      },
      {
        onSuccess: (m) => setDryRunResult(m),
        onError: (e) => setErr(e instanceof Error ? e.message : t('Failed to evaluate migration compatibility')),
      },
    );
  };

  const handleExecute = () => {
    setErr(null);
    execMut.mutate(
      {
        targetKind: 'workload',
        targetId: workloadId,
        destinationPeerId,
        strategy,
        live: false,
        stopSourceAfterSuccess,
      },
      {
        onSuccess: () => setDryRunResult(null),
        onError: (e) => setErr(e instanceof Error ? e.message : t('Failed to execute workload migration')),
      },
    );
  };

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Supported Workload Relocation & Migration')}
        subtitle={t('Verify compatibility and execute fenced restart-based relocation across connected peers. CRIU checkpoint, stopped-container, and live/cold VM migration remain disabled in this release.')}
      />

      {canManage && !isRemote && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Plan or Execute Workload Migration')}</h2>
          <p className="mt-[0.2rem] text-[0.75rem] text-ink-3">
            {t('Only verified restart_relocation (with positive destination startup verification before source cleanup) is enabled. Checkpoint and VM migration strategies are disabled.')}
          </p>
          <div className="mt-[0.7rem] grid grid-cols-1 gap-[0.65rem] sm:grid-cols-3">
            <label className="block text-[0.78rem] text-ink-2">
              {t('Source Servix Workload')}
              <select
                value={workloadId}
                onChange={(e) => setWorkloadId(e.target.value)}
                className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
              >
                <option value="">{t('Select registered workload...')}</option>
                {migratableWorkloads.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.state} · {w.runtime})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Destination Peer')}
              <select
                value={destinationPeerId}
                onChange={(e) => setDestinationPeerId(e.target.value)}
                className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
              >
                <option value="">{t('Select peer installation...')}</option>
                {peers.map((p) => (
                  <option key={p.peerId!} value={p.peerId!}>
                    {p.serverName} ({p.installationId.slice(0, 8)})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Migration Strategy')}
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value as ComputeMigrationStrategy)}
                className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
              >
                {STRATEGY_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value} disabled={!s.supported}>
                    {t(s.labelKey)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="mt-[0.65rem] flex items-center gap-[0.45rem] text-[0.8rem] text-ink-2">
            <input
              type="checkbox"
              checked={stopSourceAfterSuccess}
              onChange={(e) => setStopSourceAfterSuccess(e.target.checked)}
              className="h-[0.95rem] w-[0.95rem] accent-brand"
            />
            {t('Stop and clean up source workload after destination startup verifies')}
          </label>

          {err && <p className="mt-[0.5rem] text-[0.8rem] text-red">{err}</p>}

          <div className="mt-[0.75rem] flex flex-wrap gap-[0.55rem]">
            <button
              type="button"
              onClick={handleDryRun}
              disabled={dryRunMut.isPending || !workloadId || !destinationPeerId}
              className="rounded-[0.4rem] border border-brand/50 bg-brand/15 px-[0.85rem] py-[0.4rem] text-[0.8rem] font-semibold text-brand-2 hover:bg-brand/25 disabled:opacity-50"
            >
              {t('Dry-Run Compatibility Check')}
            </button>
            <button
              type="button"
              onClick={handleExecute}
              disabled={execMut.isPending || !workloadId || !destinationPeerId}
              className="rounded-[0.4rem] bg-brand px-[0.9rem] py-[0.4rem] text-[0.8rem] font-semibold text-white hover:bg-brand/90 disabled:opacity-50"
            >
              {t('Execute Fenced Migration')}
            </button>
          </div>

          {dryRunResult && (
            <div className="mt-[0.8rem] rounded-[0.45rem] border border-line bg-[#061325] p-[0.75rem] text-[0.78rem]">
              <div className="flex flex-wrap items-center justify-between gap-[0.4rem]">
                <strong className="text-white">
                  {dryRunResult.strategy} · {dryRunResult.compatible ? t('Compatible') : t('Blocked')}
                </strong>
                <span className="font-mono text-[0.72rem] text-brand-2">
                  {dryRunResult.compatibilityReport.liveSupported ? 'live' : 'cold/restart'}
                </span>
              </div>
              <p className="mt-[0.2rem] text-ink-2">{dryRunResult.reason}</p>
              <ul className="mt-[0.45rem] space-y-[0.2rem] text-[0.74rem] text-ink-3">
                {Object.entries(dryRunResult.compatibilityReport.prerequisites).map(([name, passed]) => (
                  <li key={name} className={passed ? 'text-green' : 'text-amber'}>
                    {passed ? '✓' : '✕'} {name}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="rounded-card border border-line bg-panel p-[1rem]">
        <h2 className="text-[0.95rem] font-semibold text-white">{t('Migration History & Active Transfers')}</h2>
        <div className="mt-[0.65rem] space-y-[0.55rem]">
          {(migrationsQ.data ?? []).map((m) => (
            <div key={m.id} className="rounded-[0.45rem] border border-line bg-[#061325] p-[0.75rem] text-[0.78rem]">
              <div className="flex flex-wrap items-center justify-between gap-[0.4rem]">
                <strong className="text-white">
                  {m.strategy} ({m.sourceInstallationId.slice(0, 8)} → {m.destinationInstallationId.slice(0, 8)})
                </strong>
                <div className="flex items-center gap-[0.45rem]">
                  <span className="font-mono text-[0.72rem] text-brand-2">{m.state}</span>
                  {canManage && ['planned', 'preflight_passed', 'reserving', 'transferring', 'verifying_destination'].includes(m.state) && (
                    <button
                      type="button"
                      onClick={() => cancelMut.mutate(m.id)}
                      className="rounded border border-red/40 bg-red/10 px-[0.45rem] py-[0.12rem] text-[0.72rem] text-red"
                    >
                      {t('Cancel')}
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-[0.2rem] text-ink-3">
                {m.targetKind}:{m.targetId.slice(0, 8)} · {t('Transferred')}: {formatBytes(m.stateBytesTransferred)} ·{' '}
                {m.compatibilityReport.estimatedDowntimeMs != null ? `${m.compatibilityReport.estimatedDowntimeMs} ms` : '—'}
              </p>
              {(m.error || m.reason) && <p className="mt-[0.2rem] text-ink-2">{m.error ?? m.reason}</p>}
            </div>
          ))}
          {!(migrationsQ.data?.length) && (
            <p className="text-[0.8rem] text-ink-3">{t('No workload migrations recorded yet.')}</p>
          )}
        </div>
      </div>
    </section>
  );
}
