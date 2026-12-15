// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { t } from '@/lib/i18n';
import { useComputeProtectionEvents } from '../api/queries';
import { ComputeHeader } from './compute-header';

export function ComputeActivityView() {
  const eventsQ = useComputeProtectionEvents(100);
  const events = eventsQ.data ?? [];

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Compute Activity')}
        subtitle={t('Audit-correlated history of policy revisions, enforcement checks, protection state transitions, and emergency stops.')}
      />

      <div className="rounded-card border border-line bg-panel p-[1rem]">
        {events.length === 0 ? (
          <p className="py-[1rem] text-center text-[0.82rem] text-muted">{t('No Compute activity events recorded yet.')}</p>
        ) : (
          <div className="divide-y divide-line">
            {events.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-start justify-between gap-[0.6rem] py-[0.6rem]">
                <div>
                  <div className="flex items-center gap-[0.45rem] text-[0.82rem]">
                    <span className="font-semibold text-white">{ev.kind}</span>
                    {ev.nextState && (
                      <span className="rounded bg-white/10 px-[0.4rem] py-[0.1rem] text-[0.7rem] text-brand-2">
                        {ev.previousState ?? '—'} → {ev.nextState}
                      </span>
                    )}
                  </div>
                  <p className="mt-[0.15rem] text-[0.76rem] text-ink-2">{ev.detail}</p>
                </div>
                <span className="text-[0.72rem] text-muted">{new Date(ev.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
