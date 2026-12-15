// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { t } from '@/lib/i18n';
import { useTriggerComputeRebalance } from '../api/actions/use-trigger-rebalance';
import { useComputeCooperation } from '../api/queries';
import { formatBytes, formatMillicores } from '../compute-format';
import { ComputeHeader } from './compute-header';

export function ComputeCooperationView() {
  const coopQ = useComputeCooperation();
  const rebalanceMut = useTriggerComputeRebalance();
  const data = coopQ.data;

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Cooperation & Peer Assistance')}
        subtitle={t('Symmetric server-to-server resource sharing metrics, peer link quality, overload status, assistance sessions, and network-aware scheduling decisions.')}
      />

      {data && (
        <>
          <div className="grid grid-cols-1 gap-[0.8rem] sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-card border border-line bg-panel p-[0.9rem]">
              <div className="text-[0.75rem] text-ink-3">{t('Resource Sharing')}</div>
              <div className={`mt-[0.25rem] text-[1.1rem] font-semibold uppercase ${data.resourceSharingEnabled ? 'text-green' : 'text-amber'}`}>
                {data.resourceSharingEnabled ? t('Enabled') : t('Disabled')}
              </div>
              <div className="mt-[0.2rem] text-[0.75rem] text-ink-2">
                {t('Distributed')}: {data.distributedEligiblePct ?? 0}% ({data.localWorkloadsCount ?? 0} {t('local')})
              </div>
            </div>
            <div className="rounded-card border border-line bg-panel p-[0.9rem]">
              <div className="text-[0.75rem] text-ink-3">{t('Overload Detector State')}</div>
              <div className="mt-[0.25rem] text-[1.1rem] font-semibold uppercase text-white">{data.overload.state}</div>
              <div className="mt-[0.2rem] text-[0.75rem] text-ink-2">
                {t('Queue')}: {data.overload.queuedCount} · {t('Running')}: {data.overload.runningCount}
              </div>
            </div>
            <div className="rounded-card border border-line bg-panel p-[0.9rem]">
              <div className="text-[0.75rem] text-ink-3">{t('Tasks Offloaded / Executed')}</div>
              <div className="mt-[0.25rem] text-[1.1rem] font-semibold text-white">
                {data.totalTasksOffloaded} / {data.totalTasksExecutedForPeers}
              </div>
              <div className="mt-[0.2rem] text-[0.75rem] text-ink-2">
                {t('Providers')}: {data.activeProvidingPeers} · {t('Requesters')}: {data.activeRequestingPeers}
              </div>
            </div>
            <div className="rounded-card border border-line bg-panel p-[0.9rem]">
              <div className="text-[0.75rem] text-ink-3">{t('Resources Contributed')}</div>
              <div className="mt-[0.25rem] text-[1.05rem] font-semibold text-white">{formatMillicores(data.totalCpuContributedMillicores)}</div>
              <div className="mt-[0.2rem] text-[0.75rem] text-ink-2">{formatBytes(data.totalMemoryContributedBytes)}</div>
            </div>
            <div className="rounded-card border border-line bg-panel p-[0.9rem]">
              <div className="text-[0.75rem] text-ink-3">{t('Transferred & Received')}</div>
              <div className="mt-[0.25rem] text-[1.05rem] font-semibold text-white">{formatBytes(data.totalDataTransferredBytes ?? 0)}</div>
              <div className="mt-[0.2rem] text-[0.75rem] text-ink-2">
                {formatMillicores(data.totalCpuConsumedMillicores)} · {formatBytes(data.totalMemoryConsumedBytes)}
              </div>
            </div>
          </div>

          <div className="rounded-card border border-line bg-panel p-[1rem]">
            <h2 className="text-[0.95rem] font-semibold text-white">{t('Measured Peer Network Links')}</h2>
            <div className="mt-[0.6rem] overflow-x-auto">
              <table className="w-full text-left text-[0.8rem]">
                <thead>
                  <tr className="border-b border-line text-ink-3">
                    <th className="py-[0.45rem] pr-[0.6rem]">{t('Peer Server')}</th>
                    <th className="py-[0.45rem] pr-[0.6rem]">{t('Link Class')}</th>
                    <th className="py-[0.45rem] pr-[0.6rem]">{t('RTT / Jitter')}</th>
                    <th className="py-[0.45rem] pr-[0.6rem]">{t('Loss')}</th>
                    <th className="py-[0.45rem]">{t('Throughput')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.peerNetworkMetrics ?? []).map((m) => (
                    <tr key={m.peerInstallationId} className="border-b border-line/50">
                      <td className="py-[0.45rem] pr-[0.6rem] text-white">{m.displayName}</td>
                      <td className="py-[0.45rem] pr-[0.6rem] uppercase font-mono text-[0.74rem] text-brand-2">{m.connectionClass}</td>
                      <td className="py-[0.45rem] pr-[0.6rem] text-ink-2">{m.rttMs ?? '—'} ms (±{m.jitterMs ?? '—'} ms)</td>
                      <td className="py-[0.45rem] pr-[0.6rem] text-ink-2">{m.packetLossPct ?? '—'}%</td>
                      <td className="py-[0.45rem] text-ink-2">
                        {m.throughputBytesPerSec != null ? `${((m.throughputBytesPerSec * 8) / 1e6).toFixed(1)} Mbps` : '—'} ({m.measurementSource} · {m.networkConfidence})
                      </td>
                    </tr>
                  ))}
                  {!(data.peerNetworkMetrics ?? []).length && (
                    <tr><td colSpan={5} className="py-[0.85rem] text-center text-ink-3">{t('No peer link measurements recorded yet.')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-card border border-line bg-panel p-[1rem]">
            <div className="flex items-center justify-between">
              <h2 className="text-[0.95rem] font-semibold text-white">{t('Assistance Sessions')}</h2>
              <button
                type="button"
                onClick={() => rebalanceMut.mutate()}
                disabled={rebalanceMut.isPending}
                className="rounded-[0.4rem] border border-line-strong bg-field px-[0.75rem] py-[0.35rem] text-[0.78rem] text-ink hover:text-white"
              >
                {t('Evaluate Now')}
              </button>
            </div>
            <div className="mt-[0.6rem] overflow-x-auto">
              <table className="w-full text-left text-[0.8rem]">
                <thead>
                  <tr className="border-b border-line text-ink-3">
                    <th className="py-[0.45rem] pr-[0.6rem]">{t('Role')}</th>
                    <th className="py-[0.45rem] pr-[0.6rem]">{t('Peer Server')}</th>
                    <th className="py-[0.45rem] pr-[0.6rem]">{t('Tasks')}</th>
                    <th className="py-[0.45rem] pr-[0.6rem]">{t('Transfer Overhead')}</th>
                    <th className="py-[0.45rem] pr-[0.6rem]">{t('Reclamations')}</th>
                    <th className="py-[0.45rem]">{t('State')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sessions.map((s) => (
                    <tr key={s.id} className="border-b border-line/50">
                      <td className="py-[0.45rem] pr-[0.6rem] text-white uppercase">{s.role}</td>
                      <td className="py-[0.45rem] pr-[0.6rem] text-ink-2">{s.remoteServerName ?? s.remoteInstallationId}</td>
                      <td className="py-[0.45rem] pr-[0.6rem] text-ink-2">{s.tasksCompleted} / {s.tasksTransferred}</td>
                      <td className="py-[0.45rem] pr-[0.6rem] text-ink-2">{s.transferOverheadMs} ms</td>
                      <td className="py-[0.45rem] pr-[0.6rem] text-ink-2">{s.reclamationEvents}</td>
                      <td className="py-[0.45rem] font-mono text-[0.76rem] text-brand-2">{s.state}</td>
                    </tr>
                  ))}
                  {!data.sessions.length && (
                    <tr><td colSpan={6} className="py-[1rem] text-center text-ink-3">{t('No bilateral assistance sessions recorded yet.')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-card border border-line bg-panel p-[1rem]">
            <h2 className="text-[0.95rem] font-semibold text-white">{t('Recent Cooperative Scheduling Decisions')}</h2>
            <div className="mt-[0.6rem] space-y-[0.55rem]">
              {data.recentDecisions.map((d) => (
                <div key={d.id} className="rounded-[0.45rem] border border-line bg-[#061325] p-[0.75rem] text-[0.78rem]">
                  <div className="flex flex-wrap items-center justify-between gap-[0.4rem]">
                    <span className="font-semibold text-white">{d.workloadName ?? d.workloadId ?? t('Queue Check')}</span>
                    <span className="font-mono text-[0.74rem] text-brand-2">{d.decision} ({d.trigger})</span>
                  </div>
                  <p className="mt-[0.2rem] text-ink-2">{d.reason}</p>
                  {d.candidates.length > 0 && (
                    <div className="mt-[0.35rem] flex flex-wrap gap-[0.35rem]">
                      {d.candidates.map((c) => (
                        <span key={c.installationId} className="rounded border border-line px-[0.4rem] py-[0.1rem] text-[0.72rem] text-ink-3">
                          {c.serverName}: {c.eligible ? `${t('score')} ${c.score}` : c.rejectionReason}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {!data.recentDecisions.length && (
                <p className="text-[0.8rem] text-ink-3">{t('No scheduling decisions logged yet.')}</p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
