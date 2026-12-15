// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { AlertCircle, AlertTriangle, CheckCircle, Info } from 'lucide-react';
import type { UpsEvent } from '@servix/types';
import { t } from '@/lib/i18n';

export function RecentEventsCard({ events }: { events: UpsEvent[] }) {
  const getIcon = (sev: UpsEvent['severity']) => {
    switch (sev) {
      case 'success':
        return <CheckCircle className="h-4 w-4 text-emerald-400" />;
      case 'warning':
        return <AlertTriangle className="h-4 w-4 text-amber-400" />;
      case 'critical':
        return <AlertCircle className="h-4 w-4 text-rose-400" />;
      default:
        return <Info className="h-4 w-4 text-blue-400" />;
    }
  };

  return (
    <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
      <div className="flex items-center justify-between border-b border-line/50 pb-2">
        <h3 className="text-[0.78rem] font-medium text-ink">{t('Recent Events')}</h3>
      </div>

      <div className="mt-3 flex flex-col divide-y divide-line/40">
        {!events.length && <p className="text-sm text-ink-3">{t('No events recorded yet.')}</p>}
        {events.map((evt) => (
          <div
            key={evt.id}
            className="flex flex-wrap items-start justify-between gap-2 py-2 text-[0.74rem]"
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5">{getIcon(evt.severity)}</div>
              <div>
                <div className="font-medium text-ink">{evt.title}</div>
                <div className="text-[0.68rem] text-ink-3">{evt.description}</div>
              </div>
            </div>
            <span className="font-mono text-[0.68rem] text-ink-3">
              {new Date(evt.timestamp).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
