// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { useVmLogs } from '../../api/queries';
import { t } from '@/lib/i18n';

/** Tail of the QEMU log libvirt keeps for the VM. */
export function VmLogs({ name }: { name: string }) {
  const [tail, setTail] = useState(200);
  const { data, isLoading } = useVmLogs(name, tail);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-[0.4rem] flex items-center justify-between text-[0.72rem] text-ink-2">
        <span>{t('/var/log/libvirt/qemu/{name}.log', { name })}</span>
        <select
          aria-label={t('Lines')}
          value={tail}
          onChange={(e) => setTail(Number(e.target.value))}
          className="rounded-[0.3rem] border border-line-strong bg-field px-[0.4rem] py-[0.15rem] text-ink"
        >
          {[100, 200, 500, 1000].map((n) => (
            <option key={n} value={n}>
              {t('Last {n} lines', { n })}
            </option>
          ))}
        </select>
      </div>
      <pre className="scrollbar-thin min-h-0 flex-1 overflow-auto rounded-[0.45rem] border border-line bg-[#020b18] p-[0.55rem] font-mono text-[0.62rem] leading-[0.95rem] whitespace-pre-wrap text-ink">
        {isLoading
          ? 'Loading…'
          : data?.logs
            ? data.logs.split('\n').map((l, i) => (
                <span
                  key={i}
                  className={`block ${/error|fail/i.test(l) ? 'text-red' : /warn/i.test(l) ? 'text-amber' : /starting up|shutting down/.test(l) ? 'text-brand-2' : ''}`}
                >
                  {l}
                </span>
              ))
            : 'No log yet.'}
      </pre>
    </div>
  );
}
