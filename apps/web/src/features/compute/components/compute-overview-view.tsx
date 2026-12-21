// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { adminLinks } from '../simple/model';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { ServerRoleBadge } from '@/features/connect/components/remote-banner';
import { t } from '@/lib/i18n';
import { useComputePool } from '../api/queries';
import { formatBytes, formatMillicores, PROTECTION_STATE_META, REASON_LABELS } from '../compute-format';
import { ComputeHeader } from './compute-header';

export function ComputeOverviewView() {
  const poolQ = useComputePool();
  const pool = poolQ.data;

  const kpis = pool
    ? [
        { label: t('Hardware CPU Inventory'), value: formatMillicores(pool.totalPhysicalCpuMillicores), sub: t('Effective: {val}', { val: formatMillicores(pool.totalEffectiveCpuMillicores) }) },
        { label: t('Installed Memory'), value: formatBytes(pool.totalInstalledMemoryBytes), sub: t('Weighted utilization: {pct}', { pct: pool.weightedMemoryUtilizationPct == null ? '—' : `${pool.weightedMemoryUtilizationPct}%` }) },
        { label: t('Contributed CPU Budget'), value: formatMillicores(pool.totalContributedCpuMillicores), sub: t('Eligible now: {val}', { val: formatMillicores(pool.totalEligibleCpuMillicores) }) },
        { label: t('Contributed Memory Budget'), value: formatBytes(pool.totalContributedMemoryBytes), sub: t('Eligible now: {val}', { val: formatBytes(pool.totalEligibleMemoryBytes) }) },
        { label: t('Reserved / Shared Usage'), value: formatMillicores(pool.totalReservedCpuMillicores), sub: t('Active CPU: {cpu} · RAM: {mem}', { cpu: formatMillicores(pool.totalActiveSharedCpuMillicores), mem: formatBytes(pool.totalActiveSharedMemoryBytes) }) },
        { label: t('Approved Storage & GPUs'), value: formatBytes(pool.totalApprovedStorageBytes), sub: t('GPUs detected: {count} (disabled by default)', { count: pool.totalGpus }) },
      ]
    : [];

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        poolWide
        title={t('Compute Overview')}
        subtitle={t('Use spare server capacity for background work.')}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {adminLinks(t).map(([id, title, hint]) => <Link key={id} href={`/compute/${id}`} className="rounded-card border border-line bg-panel p-4 hover:border-brand">
          <strong className="block text-ink">{title}</strong><span className="text-ink-2">{hint}</span>
        </Link>)}
      </div>
      {pool && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-[0.6rem]">
            <div className="flex flex-wrap gap-[0.5rem] text-[0.8rem]">
              <span className="rounded-[0.4rem] border border-green/35 bg-green/10 px-[0.65rem] py-[0.25rem] text-green">
                {t('Online nodes: {count}', { count: pool.onlineNodeCount })}
              </span>
              <span className="rounded-[0.4rem] border border-brand/40 bg-brand/10 px-[0.65rem] py-[0.25rem] text-brand-2">
                {t('Contributing: {count}', { count: pool.contributingNodeCount })}
              </span>
              <span className="rounded-[0.4rem] border border-amber/40 bg-amber/10 px-[0.65rem] py-[0.25rem] text-amber">
                {t('Restricted / Throttling: {count}', { count: pool.restrictedNodeCount })}
              </span>
              <span className="rounded-[0.4rem] border border-red/40 bg-red/10 px-[0.65rem] py-[0.25rem] text-red">
                {t('Protected / Stopped: {count}', { count: pool.protectedNodeCount })}
              </span>
              <span className="rounded-[0.4rem] border border-line bg-white/5 px-[0.65rem] py-[0.25rem] text-ink-2">
                {t('Unavailable: {count}', { count: pool.unavailableNodeCount })}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void poolQ.refetch()}
              disabled={poolQ.isFetching}
              className="flex h-[2rem] items-center gap-[0.4rem] rounded-[0.4rem] border border-line-strong bg-field px-[0.7rem] text-[0.78rem] text-ink hover:border-brand/60"
            >
              <RefreshCw className={`h-[0.85rem] w-[0.85rem] ${poolQ.isFetching ? 'animate-spin' : ''}`} />
              {t('Refresh Pool')}
            </button>
          </div>

          <details className="space-y-3">
          <summary className="cursor-pointer text-brand-2">{t('Server details')}</summary>
          <div className="grid grid-cols-1 gap-[0.75rem] md:grid-cols-2 xl:grid-cols-3">
            {kpis.map((k) => (
              <div key={k.label} className="rounded-card border border-line bg-panel p-[0.9rem]">
                <p className="text-[0.76rem] font-medium text-ink-2">{k.label}</p>
                <p className="mt-[0.3rem] text-[1.25rem] font-bold text-white">{k.value}</p>
                <p className="mt-[0.2rem] text-[0.74rem] text-muted">{k.sub}</p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-card border border-line bg-panel">
            <div className="border-b border-line px-[1rem] py-[0.75rem]">
              <h2 className="text-[0.95rem] font-semibold text-white">{t('Node Resource Summary')}</h2>
              <p className="text-[0.76rem] text-ink-2">
                {t('Distinct totals: verified hardware inventory, configured contribution cap, currently eligible capacity, and active reservations.')}
              </p>
            </div>
            <table className="w-full text-left text-[0.82rem]">
              <thead className="border-b border-line bg-[#061325] text-[0.74rem] text-ink-2 uppercase">
                <tr>
                  <th className="px-[0.9rem] py-[0.6rem]">{t('Server')}</th>
                  <th className="px-[0.9rem] py-[0.6rem]">{t('Connection')}</th>
                  <th className="px-[0.9rem] py-[0.6rem]">{t('CPU / RAM Usage')}</th>
                  <th className="px-[0.9rem] py-[0.6rem]">{t('Contribution')}</th>
                  <th className="px-[0.9rem] py-[0.6rem]">{t('Eligible Now')}</th>
                  <th className="px-[0.9rem] py-[0.6rem]">{t('Reserved')}</th>
                  <th className="px-[0.9rem] py-[0.6rem]">{t('Protection State')}</th>
                  <th className="px-[0.9rem] py-[0.6rem]">{t('Enforcement')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pool.nodes.map((n) => {
                  const protMeta = PROTECTION_STATE_META[n.protectionState];
                  return (
                    <tr key={n.installationId} className="hover:bg-white/[0.02]">
                      <td className="px-[0.9rem] py-[0.65rem]">
                        <div className="flex items-center gap-[0.45rem]">
                          <span className="font-semibold text-white">{n.serverName}</span>
                          {n.isLocal && (
                            <span className="rounded bg-brand/20 px-[0.35rem] py-[0.1rem] text-[0.68rem] text-brand-2">
                              {t('Local')}
                            </span>
                          )}
                          <ServerRoleBadge roleLabel={n.roleLabel} customRoleLabel={n.customRoleLabel} compact />
                        </div>
                        <p className="mt-[0.15rem] text-[0.7rem] text-muted">{n.installationId}</p>
                      </td>
                      <td className="px-[0.9rem] py-[0.65rem] text-ink">
                        <span className="capitalize">{n.connectionState}</span>
                        {n.stale && <span className="ml-[0.35rem] text-[0.7rem] text-amber">{t('(Stale)')}</span>}
                      </td>
                      <td className="px-[0.9rem] py-[0.65rem] text-ink">
                        {n.inventory ? (
                          <div>
                            <div>{t('CPU: {pct}', { pct: n.inventory.cpu.utilizationPct == null ? '—' : `${n.inventory.cpu.utilizationPct}%` })}</div>
                            <div className="text-[0.74rem] text-ink-2">
                              {t('RAM: {used} / {tot}', { used: formatBytes(n.inventory.memory.usedBytes), tot: formatBytes(n.inventory.memory.totalBytes) })}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-[0.9rem] py-[0.65rem] text-ink">
                        {n.contributionEnabled ? (
                          <div>
                            <div className="capitalize">{n.contributionMode}</div>
                            <div className="text-[0.74rem] text-ink-2">
                              {formatMillicores(n.capacity?.maxContributedCpuMillicores)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted">{t('Disabled')}</span>
                        )}
                      </td>
                      <td className="px-[0.9rem] py-[0.65rem]">
                        {n.capacity && n.capacity.eligible ? (
                          <div>
                            <div className="font-medium text-green">{formatMillicores(n.capacity.eligibleCpuMillicores)}</div>
                            <div className="text-[0.74rem] text-ink-2">{formatBytes(n.capacity.eligibleMemoryBytes)}</div>
                          </div>
                        ) : (
                          <div>
                            <div className="text-muted">0</div>
                            {n.reasonCodes[0] && (
                              <div className="text-[0.7rem] text-amber">{t(REASON_LABELS[n.reasonCodes[0]])}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-[0.9rem] py-[0.65rem] text-ink">
                        {n.capacity ? formatMillicores(n.capacity.committedCpuMillicores + n.capacity.pendingReservedCpuMillicores) : '—'}
                      </td>
                      <td className="px-[0.9rem] py-[0.65rem]">
                        <span className={`inline-flex rounded-[0.35rem] border px-[0.45rem] py-[0.15rem] text-[0.72rem] font-medium ${protMeta.badgeClass}`}>
                          {t(protMeta.labelKey)}
                        </span>
                      </td>
                      <td className="px-[0.9rem] py-[0.65rem] text-[0.76rem]">
                        {n.enforcementSupported ? (
                          <span className="text-green">{t('cgroups v2 ready')}</span>
                        ) : (
                          <span className="text-amber">{t('Unsupported / Degraded')}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </details>
        </>
      )}
    </section>
  );
}
