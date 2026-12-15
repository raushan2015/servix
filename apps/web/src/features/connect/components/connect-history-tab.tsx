// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectEventView } from '@servix/types';
import { History } from 'lucide-react';
import { t } from '@/lib/i18n';

export function ConnectHistoryTab({ events }: { events: ConnectEventView[] }) {
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-line-strong py-[3rem] text-center">
        <History className="h-[2rem] w-[2rem] text-muted" />
        <p className="mt-[0.7rem] text-[0.9rem] font-medium text-white">{t('No connection history yet')}</p>
        <p className="mt-[0.2rem] text-[0.78rem] text-ink-2">
          {t('Pairing requests, acceptances, rejections, health changes, and revocations appear here.')}
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-card border border-line bg-panel">
      <table className="w-full text-left text-[0.8rem]">
        <thead className="border-b border-line bg-panel-2/60 text-[0.72rem] uppercase text-ink-2">
          <tr>
            <th className="px-[0.9rem] py-[0.65rem]">{t('Time')}</th>
            <th className="px-[0.9rem] py-[0.65rem]">{t('Server')}</th>
            <th className="px-[0.9rem] py-[0.65rem]">{t('Event')}</th>
            <th className="px-[0.9rem] py-[0.65rem]">{t('Details')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {events.map((ev) => (
            <tr key={ev.id} className="hover:bg-white/[0.02]">
              <td className="whitespace-nowrap px-[0.9rem] py-[0.6rem] text-ink-2">
                {new Date(ev.createdAt).toLocaleString()}
              </td>
              <td className="px-[0.9rem] py-[0.6rem] font-medium text-white">
                {ev.peerName ?? ev.peerInstallationId?.slice(0, 8) ?? '—'}
              </td>
              <td className="px-[0.9rem] py-[0.6rem] font-mono text-[0.74rem] text-brand-2">{ev.kind}</td>
              <td className="px-[0.9rem] py-[0.6rem] text-ink-2">{ev.detail ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
