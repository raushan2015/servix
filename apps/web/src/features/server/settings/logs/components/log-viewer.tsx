// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LogEntry } from '@servix/types';
import { ChevronDown, Pause, Play, ScrollText } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { LogLine } from './log-line';
import { t } from '@/lib/i18n';

export type ViewOrder = 'live' | 'newest';

const scrollToLatest = (el: HTMLDivElement | null, order: ViewOrder) => {
  if (el) el.scrollTop = order === 'newest' ? 0 : el.scrollHeight;
};

/** Log lines with Live View order, Pause/Resume, and Scroll to Latest; follows new lines when asked. */
export function LogViewer({ entries, loading, error, truncated, selected, order, live, follow, timestamps, highlight, onOrder, onPause, onSelect }: { entries: LogEntry[]; loading: boolean; error?: string; truncated: boolean; selected: string | null; order: ViewOrder; live: boolean; follow: boolean; timestamps: boolean; highlight: boolean; onOrder: (o: ViewOrder) => void; onPause: () => void; onSelect: (e: LogEntry) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const rows = order === 'newest' ? [...entries].reverse() : entries;
  const toLatest = () => scrollToLatest(box.current, order);
  const last = entries[entries.length - 1]?.id;
  // Follow: jump to the newest line whenever one arrives.
  useEffect(() => {
    if (follow && last) scrollToLatest(box.current, order);
  }, [last, follow, order]);
  return (
    <Panel
      icon={ScrollText}
      title={t('Log Viewer')}
      subtitle={t('Real-time log output with filtering and search.')}
      className="min-h-0"
      actions={
        <>
          <label className="relative flex h-[2.1rem] w-[7.4rem] items-center rounded-[0.35rem] border border-line-strong bg-[#071528] pl-[0.7rem] text-[0.78rem] text-white">
            <span className={`mr-[0.5rem] h-[0.55rem] w-[0.55rem] rounded-full ${live ? 'bg-green' : 'bg-subtle'}`} />
            <select aria-label={t('View')} value={order} onChange={(e) => onOrder(e.target.value as ViewOrder)} className="h-full flex-1 appearance-none bg-transparent pr-[1.4rem] outline-none">
              <option value="live">{t('Live View')}</option>
              <option value="newest">{t('Newest First')}</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-[0.5rem] h-[0.9rem] w-[0.9rem] text-ink" />
          </label>
          <Btn variant="primary" size="md" className="w-[5.5rem]" onClick={onPause} icon={live ? <Pause className="h-[0.95rem] w-[0.95rem]" /> : <Play className="h-[0.95rem] w-[0.95rem]" />}>
            {live ? t('Pause') : t('Resume')}
          </Btn>
          <Btn variant="primary" size="md" className="w-[6.6rem]" onClick={toLatest}>
            {t('Scroll to Latest')}
          </Btn>
        </>
      }
    >
      <div ref={box} className="scrollbar-thin mx-[0.6rem] mt-[0.5rem] mb-[0.6rem] min-h-0 flex-1 overflow-auto rounded-[0.35rem] border border-line-soft bg-[#030c19] py-[0.3rem]">
        {loading && <p className="p-[0.7rem] text-[0.78rem] text-ink-2">{t('Reading logs…')}</p>}
        {error && <p className="p-[0.7rem] text-[0.78rem] text-red">{error}</p>}
        {!loading && !error && !rows.length && <p className="p-[0.7rem] text-[0.78rem] text-ink-2">{t('No log entries match these filters.')}</p>}
        {truncated && order === 'live' && <p className="px-[0.7rem] pb-[0.2rem] text-[0.7rem] text-ink-2">{t('Older matching entries are not shown — narrow the time range or search to see them.')}</p>}
        {rows.map((e, i) => (
          <LogLine key={e.id} n={order === 'newest' ? rows.length - i : i + 1} e={e} selected={selected === e.id} timestamps={timestamps} highlight={highlight} onSelect={() => onSelect(e)} />
        ))}
      </div>
    </Panel>
  );
}
