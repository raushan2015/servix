// Author: RAUSHAN KUMAR CHAUDHARY
import type { ProcessCounts } from '@servix/types';
import { MemoryStick } from 'lucide-react';
import { Panel } from '@/features/server/settings/components/panel';
import { t } from '@/lib/i18n';

/** Donut of running / sleeping / stopped / zombie (idle kernel threads count as sleeping). */
export function ProcessStatesCard({ counts }: { counts?: ProcessCounts }) {
  const parts = [
    { label: t('Running'), value: counts?.running ?? 0, color: '#17d98b' },
    { label: t('Sleeping'), value: (counts?.sleeping ?? 0) + (counts?.idle ?? 0), color: '#3b82f6' },
    { label: t('Stopped'), value: counts?.stopped ?? 0, color: '#facc15' },
    { label: t('Zombie'), value: counts?.zombie ?? 0, color: '#ef4444' },
  ];
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const r = 15.9155;
  let offset = 25;
  return (
    <Panel icon={MemoryStick} title={t('Process States')} compact>
      <div className="mx-[0.8rem] mt-[0.3rem] flex flex-1 items-center gap-[0.9rem]">
        <svg viewBox="0 0 42 42" className="h-[5.8rem] w-[5.8rem] shrink-0" role="img" aria-label={t('Process states')}>
          <circle cx="21" cy="21" r={r} fill="none" stroke="#10233f" strokeWidth="6.5" />
          {parts.map((p) => {
            const len = (p.value / total) * 100;
            const el = <circle key={p.label} cx="21" cy="21" r={r} fill="none" stroke={p.color} strokeWidth="6.5" strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={offset} />;
            offset -= len;
            return el;
          })}
        </svg>
        <ul className="min-w-0 flex-1 space-y-[0.45rem] text-[0.74rem] whitespace-nowrap">
          {parts.map((p) => (
            <li key={p.label} className="flex items-center gap-[0.5rem]">
              <span className="h-[0.7rem] w-[0.7rem] shrink-0 rounded-full" style={{ background: p.color }} />
              <span className="flex-1 text-ink">{p.label}</span>
              <span className="text-ink">
                {p.value} ({((p.value / total) * 100).toFixed(1)}%)
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}
