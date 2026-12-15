// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServiceDetail } from '@servix/types';
import { latency, memory } from '../../systems-format';
import { t } from '@/lib/i18n';

/** Requests per hour (24 bars) for measured services; resource snapshot otherwise. */
export function InspectorMetrics({ s }: { s: ServiceDetail }) {
  const bars = s.requestsByHour;
  const max = Math.max(1, ...(bars ?? []));
  return (
    <div className="flex h-full flex-col gap-[0.6rem]">
      {bars ? (
        <div className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[0.6rem]">
          <p className="flex justify-between text-[0.72rem] text-ink-2">
            <span>{t('Requests / hour (24h)')}</span>
            <span className="text-ink">{(s.requests24h ?? 0).toLocaleString('en-US')}</span>
          </p>
          <div className="mt-[0.5rem] flex h-[6rem] items-end gap-[2px]" role="img" aria-label={t('Requests per hour for the last 24 hours')}>
            {bars.map((n, i) => (
              <span key={i} title={t('{n} requests', { n })} className="flex-1 rounded-t-[2px] bg-brand" style={{ height: `${Math.max(2, (n / max) * 100)}%`, opacity: 0.45 + (i / bars.length) * 0.55 }} />
            ))}
          </div>
          <p className="mt-[0.25rem] flex justify-between text-[0.6rem] text-muted">
            <span>−24h</span>
            <span>{t('now')}</span>
          </p>
        </div>
      ) : (
        <p className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[0.6rem] text-[0.72rem] text-muted">{t('Traffic is not measured for this service yet.')}</p>
      )}
      <dl className="grid grid-cols-2 gap-[0.5rem] text-[0.72rem]">
        {(
          [
            ['CPU', s.cpuPct == null ? '–' : `${s.cpuPct}%`],
            ['Memory', memory(s.memoryMb)],
            ['Avg. latency', latency(s.avgLatencyMs)],
            ['30-day availability', s.uptimePct == null ? '–' : `${s.uptimePct}%`],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="rounded-[0.45rem] border border-line bg-panel-2/50 px-[0.6rem] py-[0.45rem]">
            <dt className="text-ink-2">{k}</dt>
            <dd className="text-[0.95rem] font-semibold text-white">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
