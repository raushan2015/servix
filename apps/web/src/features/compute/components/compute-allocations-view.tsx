// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { roleLabelText } from '@/features/connect/components/remote-banner';
import { t } from '@/lib/i18n';
import { useReleaseComputeReservation } from '../api/actions/use-release-reservation';
import { useComputeReservations } from '../api/queries';
import { formatBytes, formatMillicores } from '../compute-format';
import { ComputeHeader } from './compute-header';

export function ComputeAllocationsView() {
  const reservationsQ = useComputeReservations(50);
  const releaseMut = useReleaseComputeReservation();
  const rows = reservationsQ.data ?? [];

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Allocations & Reservations')}
        subtitle={t('See where jobs run, what resources they use and when they finish.')}
      />

      <div className="overflow-x-auto rounded-card border border-line bg-panel">
        <table className="w-full text-left text-[0.8rem]">
          <thead className="border-b border-line bg-[#061325] text-[0.72rem] text-ink-2 uppercase">
            <tr>
              <th className="px-[0.85rem] py-[0.6rem]">{t('Reservation ID')}</th>
              <th className="px-[0.85rem] py-[0.6rem]">{t('Requester → Destination')}</th>
              <th className="px-[0.85rem] py-[0.6rem]">{t('Requested Resources')}</th>
              <th className="px-[0.85rem] py-[0.6rem]">{t('Applied Limits')}</th>
              <th className="px-[0.85rem] py-[0.6rem]">{t('State')}</th>
              <th className="px-[0.85rem] py-[0.6rem]">{t('Cleanup')}</th>
              <th className="px-[0.85rem] py-[0.6rem]">{t('Lease Expires')}</th>
              <th className="px-[0.85rem] py-[0.6rem]">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-[1rem] py-[1.5rem] text-center text-muted">
                  {t('No Compute reservations or diagnostic allocations recorded.')}
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const canRelease = r.state === 'accepted' || r.state === 'active' || r.state === 'reconciling';
                const source = r.requestingServerName ?? r.requestingInstallationId.slice(0, 8);
                const destination = r.destinationServerName ?? r.destinationInstallationId.slice(0, 8);
                const local = r.requestingInstallationId === r.destinationInstallationId;
                return (
                  <tr key={r.id} className="hover:bg-white/[0.02]">
                    <td className="px-[0.85rem] py-[0.6rem] font-mono text-[0.74rem] text-white">
                      <div>{r.id.slice(0, 13)}…</div>
                      <div className="text-[0.68rem] text-muted">{r.runtime} · {r.workloadCategory}</div>
                    </td>
                    <td className="px-[0.85rem] py-[0.6rem] text-ink">
                      {r.route ? (
                        <>
                          <div>{roleLabelText(r.route.requesterRole, null)} → {roleLabelText(r.route.destinationRole, null)}</div>
                          <div className="text-[0.72rem] text-muted">
                            {r.route.inferred ? t('Inferred CI route') : <>{source} → {destination}</>}
                          </div>
                        </>
                      ) : local ? <>{t('Local')} · {destination}</> : <>{source} → {destination}</>}
                    </td>
                    <td className="px-[0.85rem] py-[0.6rem] text-ink">
                      <div>{formatMillicores(r.cpuMillicores)}</div>
                      <div className="text-[0.72rem] text-ink-2">{formatBytes(r.memoryBytes)} · {formatBytes(r.storageBytes)}</div>
                    </td>
                    <td className="px-[0.85rem] py-[0.6rem] text-ink-2">
                      {r.allocation ? (
                        <div>
                          <div>{formatMillicores(r.allocation.appliedCpuMillicores)}</div>
                          <div className="text-[0.72rem]">{formatBytes(r.allocation.appliedMemoryMaxBytes)} · PIDs {r.allocation.appliedPidsMax ?? '—'}</div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-[0.85rem] py-[0.6rem]">
                      <span className="rounded bg-white/10 px-[0.45rem] py-[0.15rem] text-[0.72rem] font-medium capitalize text-white">
                        {r.state}
                      </span>
                      {r.rejectionReason && <div className="mt-[0.15rem] text-[0.7rem] text-red">{r.rejectionReason}</div>}
                    </td>
                    <td className="px-[0.85rem] py-[0.6rem] text-ink-2">
                      {r.allocation ? r.allocation.cleanupStatus : '—'}
                    </td>
                    <td className="px-[0.85rem] py-[0.6rem] text-[0.74rem] text-muted">
                      {new Date(r.expiresAt).toLocaleString()}
                    </td>
                    <td className="px-[0.85rem] py-[0.6rem]">
                      {canRelease ? (
                        <button
                          type="button"
                          disabled={releaseMut.isPending}
                          onClick={() => releaseMut.mutate(r.id)}
                          className="rounded-[0.35rem] border border-red/40 bg-red/10 px-[0.6rem] py-[0.2rem] text-[0.74rem] text-red hover:bg-red/20"
                        >
                          {t('Release / Cancel')}
                        </button>
                      ) : r.completion ? (
                        <div>
                          <span className="text-[0.76rem] font-medium text-green">{t('Completed')}</span>
                          {r.completion === 'reservation' && <div className="text-[0.72rem] text-muted">{t('Reservation only')}</div>}
                        </div>
                      ) : (
                        <span className="text-[0.72rem] text-muted">{t('Closed')}</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
