// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ServiceItem } from '@servix/types';
import { TriangleAlert } from 'lucide-react';
import { cpu, memory, STATE, uptimeSince } from '../systems-format';
import { ServiceIcon } from './service-icon';
import { ServiceRowMenu, type ServiceRowAction } from './service-row-menu';
import { t } from '@/lib/i18n';

const COLS = 'grid grid-cols-[3.9rem_10rem_8.1rem_8.7rem_7.1rem_9.1rem_8.9rem_minmax(0,1fr)] max-lg:min-w-[66rem] items-center';

/** Services / Containers / … table under the topology. */
export function ServicesTable({
  services,
  now,
  selectedKey,
  onSelect,
  onAction,
}: {
  services: ServiceItem[];
  now: number;
  selectedKey?: string;
  onSelect: (key: string) => void;
  onAction: (key: string, a: ServiceRowAction) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col text-[0.72rem]">
      <div className={`${COLS} h-[1.5rem] shrink-0 border-b border-line pl-[1rem] text-ink`}>
        <span>#</span>
        <span>{t('Service')}</span>
        <span>{t('Type')}</span>
        <span>{t('Status')}</span>
        <span>{t('Version')}</span>
        <span>{t('CPU / Memory')}</span>
        <span>{t('Uptime')}</span>
        <span>{t('Actions')}</span>
      </div>
      <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        {services.map((s, i) => {
          const st = STATE[s.status];
          return (
            <li key={s.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => onSelect(s.key)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(s.key))}
                className={`${COLS} h-[1.25rem] cursor-pointer pl-[1rem] ${selectedKey === s.key ? 'bg-brand/12' : 'hover:bg-white/[0.03]'}`}
              >
                <span className="text-ink-2">{String(i + 1).padStart(2, '0')}</span>
                <span className="flex min-w-0 items-center gap-[0.45rem] text-ink">
                  <ServiceIcon serviceKey={s.key} size="0.8rem" />
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="truncate text-ink-2">{s.type}</span>
                <span className={`flex items-center gap-[0.35rem] ${st.text}`}>
                  {s.status === 'warning' ? <TriangleAlert className="h-[0.7rem] w-[0.7rem] fill-amber text-[#1a1200]" /> : <span className={`h-[0.55rem] w-[0.55rem] rounded-full ${st.dot}`} />}
                  {st.label}
                </span>
                <span className="text-ink-2">{s.version ?? '–'}</span>
                <span className="text-ink-2" title={s.runsIn ? t('Runs inside the {runsIn} process', { runsIn: s.runsIn }) : undefined}>
                  {s.status === 'offline' ? '–' : s.runsIn ? t('in API process') : `${cpu(s.cpuPct)} / ${memory(s.memoryMb)}`}
                </span>
                <span className="text-ink-2">{s.status === 'offline' ? '–' : uptimeSince(s.startedAt, now)}</span>
                <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} role="presentation">
                  <ServiceRowMenu name={s.name} onAction={(a) => onAction(s.key, a)} />
                </span>
              </div>
            </li>
          );
        })}
        {!services.length && <li className="py-[1.5rem] text-center text-ink-2">{t('Nothing registered in this category yet.')}</li>}
      </ul>
    </div>
  );
}
