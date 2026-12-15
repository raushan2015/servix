// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { useContainerLogs } from '../../api/queries';
import { t } from '@/lib/i18n';

/** Last N log lines, refreshed every 5 s. */
export function InspectorLogs({ id }: { id: string }) {
  const [tail, setTail] = useState(200);
  const { data, isLoading } = useContainerLogs(id, tail);
  const lines = (data?.logs ?? '').trimEnd().split('\n');
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-[0.4rem] flex items-center justify-between text-[0.72rem] text-ink-2">
        <span>{t('Live · refreshes every 5 s')}</span>
        <select aria-label={t('Lines')} value={tail} onChange={(e) => setTail(Number(e.target.value))} className="rounded-[0.3rem] border border-line-strong bg-field px-[0.4rem] py-[0.15rem] text-ink">
          {[100, 200, 500, 1000].map((n) => (
            <option key={n} value={n}>
              {t('Last {n} lines', { n })}
            </option>
          ))}
        </select>
      </div>
      <pre className="scrollbar-thin min-h-0 flex-1 overflow-auto rounded-[0.45rem] border border-line bg-[#020b18] p-[0.55rem] font-mono text-[0.64rem] leading-[1rem] text-ink">
        {isLoading ? 'Loading…' : data?.logs ? lines.map((l, i) => {
          const m = /^(\S+Z)\s(.*)$/.exec(l);
          return (
            <span key={i} className="block">
              {m ? (
                <>
                  <span className="text-muted">{m[1]!.slice(11, 19)} </span>
                  <span className={/error|fatal|exception/i.test(m[2]!) ? 'text-red' : /warn/i.test(m[2]!) ? 'text-amber' : ''}>{m[2]}</span>
                </>
              ) : (
                l
              )}
            </span>
          );
        }) : 'No log output.'}
      </pre>
    </div>
  );
}
