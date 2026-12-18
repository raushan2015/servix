// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ResourceManagerPanel } from './resource-manager-panel';
import { useServerApi } from '@/lib/use-server-api';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { useMe } from '@/features/profile/api/queries';
import { useClearEmergencyStopCompute } from '../api/actions/use-clear-emergency-stop';
import { useUpdateComputePolicy } from '../api/actions/use-update-policy';
import { useComputePolicy, useComputeProtection } from '../api/queries';
import { formatBytes, formatMillicores, PROTECTION_STATE_META } from '../compute-format';
import { ComputeHeader } from './compute-header';

export function ComputeProtectionView() {
  const me = useMe().data;
  const { isRemote } = useServerApi();
  const canManage = me?.permissions.includes('compute:protection:manage') ?? false;
  const canPolicy = me?.permissions.includes('compute:policy:manage') ?? false;

  const protQ = useComputeProtection();
  const policyQ = useComputePolicy();
  const clearMut = useClearEmergencyStopCompute();
  const updatePolicyMut = useUpdateComputePolicy();

  const prot = protQ.data;
  const policy = policyQ.data?.policy;
  const meta = prot ? PROTECTION_STATE_META[prot.state] : null;

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Production Protection')}
        subtitle={t('Autonomous destination-host production protection, Linux PSI stall monitoring, dynamic throttling, and emergency stop.')}
      />

      {!isRemote && me?.permissions.includes('server:read') && <ResourceManagerPanel editable={me.permissions.includes('server:manage')} />}

      {prot && meta && (
        <>
          <div className="rounded-card border border-line bg-panel p-[1rem]">
            <div className="flex flex-wrap items-center justify-between gap-[0.8rem]">
              <div className="flex items-start gap-[0.75rem]">
                {prot.state === 'normal' || prot.state === 'disabled' ? (
                  <ShieldCheck className="mt-[0.15rem] h-[1.4rem] w-[1.4rem] text-green" />
                ) : (
                  <ShieldAlert className="mt-[0.15rem] h-[1.4rem] w-[1.4rem] text-amber" />
                )}
                <div>
                  <div className="flex items-center gap-[0.55rem]">
                    <span className="text-[0.82rem] text-ink-2">{t('Current Protection State')}:</span>
                    <span className={`inline-flex rounded-[0.35rem] border px-[0.55rem] py-[0.15rem] text-[0.78rem] font-semibold ${meta.badgeClass}`}>
                      {t(meta.labelKey)}
                    </span>
                    <span className="text-[0.74rem] text-muted">
                      {prot.autonomousMode ? t('Autonomous host-agent loop active') : t('Host-agent disconnected')}
                    </span>
                  </div>
                  <p className="mt-[0.3rem] text-[0.84rem] text-ink">{t(meta.textDescKey)}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-[0.5rem]">
                {prot.emergencyStopActive && canManage && (
                  <button
                    type="button"
                    disabled={clearMut.isPending}
                    onClick={() => clearMut.mutate()}
                    className="h-[2.1rem] rounded-[0.4rem] border border-brand/50 bg-brand/15 px-[0.85rem] text-[0.8rem] font-semibold text-brand-2 hover:bg-brand/25"
                  >
                    {clearMut.isPending ? t('Clearing...') : t('Resume After Emergency Stop')}
                  </button>
                )}
                {policy?.enabled && canPolicy && (
                  <button
                    type="button"
                    disabled={updatePolicyMut.isPending}
                    onClick={() => updatePolicyMut.mutate({ enabled: false, mode: 'disabled' })}
                    className="h-[2.1rem] rounded-[0.4rem] border border-line-strong bg-field px-[0.85rem] text-[0.8rem] text-ink hover:border-amber"
                  >
                    {t('Disable Contribution')}
                  </button>
                )}
                <Link
                  href="/compute/policies"
                  className="flex h-[2.1rem] items-center rounded-[0.4rem] border border-line bg-field px-[0.8rem] text-[0.8rem] text-ink-2 hover:text-white"
                >
                  {t('Review Thresholds')}
                </Link>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[0.75rem] md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-card border border-line bg-panel p-[0.9rem]">
              <p className="text-[0.75rem] text-ink-2">{t('Production vs Shared CPU')}</p>
              <p className="mt-[0.25rem] text-[1.1rem] font-bold text-white">
                {prot.productionCpuPct == null ? '—' : `${prot.productionCpuPct}%`} / {formatMillicores(prot.sharedCpuMillicores)}
              </p>
              <p className="mt-[0.15rem] text-[0.74rem] text-muted">
                {t('Shared CPU budget: {val}', { val: formatMillicores(prot.currentSharedCpuBudgetMillicores) })}
              </p>
            </div>

            <div className="rounded-card border border-line bg-panel p-[0.9rem]">
              <p className="text-[0.75rem] text-ink-2">{t('Available RAM vs Shared RAM')}</p>
              <p className="mt-[0.25rem] text-[1.1rem] font-bold text-white">
                {formatBytes(prot.productionMemoryAvailableBytes)} / {formatBytes(prot.sharedMemoryCurrentBytes)}
              </p>
              <p className="mt-[0.15rem] text-[0.74rem] text-muted">
                {t('Shared RAM budget: {val}', { val: formatBytes(prot.currentSharedMemoryBudgetBytes) })}
              </p>
            </div>

            <div className="rounded-card border border-line bg-panel p-[0.9rem]">
              <p className="text-[0.75rem] text-ink-2">{t('Linux PSI Stall (10s avg)')}</p>
              <p className="mt-[0.25rem] text-[1.1rem] font-bold text-white">
                CPU {prot.cpuPressureAvg10 ?? '—'}% · Mem {prot.memoryPressureAvg10 ?? '—'}% · IO {prot.ioPressureAvg10 ?? '—'}%
              </p>
              <p className="mt-[0.15rem] text-[0.74rem] text-muted">
                {t('OOM kills observed: {count}', { count: prot.oomEventsObserved })}
              </p>
            </div>

            <div className="rounded-card border border-line bg-panel p-[0.9rem]">
              <p className="text-[0.75rem] text-ink-2">{t('Critical Services & Workloads')}</p>
              <p className={`mt-[0.25rem] text-[1.1rem] font-bold ${prot.criticalServicesHealthy ? 'text-green' : 'text-red'}`}>
                {prot.criticalServicesHealthy ? t('All Healthy') : t('Unhealthy: {list}', { list: prot.unhealthyServices.join(', ') })}
              </p>
              <p className="mt-[0.15rem] text-[0.74rem] text-muted">
                {t('Active diagnostics: {count} · Throttling: {thr}', {
                  count: prot.activeDiagnosticCount,
                  thr: prot.throttleActive ? t('Active') : t('Inactive'),
                })}
              </p>
            </div>
          </div>

          <div className="rounded-card border border-line bg-panel p-[1rem]">
            <h2 className="text-[0.95rem] font-semibold text-white">{t('Recent Protection & Reclamation Events')}</h2>
            <div className="mt-[0.65rem] space-y-[0.45rem]">
              {prot.recentEvents.length === 0 ? (
                <p className="text-[0.8rem] text-muted">{t('No protection transitions recorded yet.')}</p>
              ) : (
                prot.recentEvents.map((ev) => (
                  <div key={ev.id} className="flex flex-wrap items-center justify-between gap-[0.5rem] rounded-[0.4rem] border border-line bg-[#061325] px-[0.8rem] py-[0.5rem] text-[0.8rem]">
                    <div>
                      <span className="font-semibold text-white">{ev.kind}</span>
                      {ev.nextState && (
                        <span className="ml-[0.45rem] text-[0.74rem] text-brand-2">
                          ({ev.previousState ?? '—'} → {ev.nextState})
                        </span>
                      )}
                      <p className="text-[0.75rem] text-ink-2">{ev.detail}</p>
                    </div>
                    <span className="text-[0.72rem] text-muted">{new Date(ev.createdAt).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
