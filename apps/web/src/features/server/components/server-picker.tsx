'use client';

import type { ServerSummary } from '@servix/types';
import { ChevronDown, ServerCog } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { t } from '@/lib/i18n';

/** The server switcher in My Server page headers (one server until remote agents exist). */
export function ServerPicker({ servers, className }: { servers?: ServerSummary[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const current = servers?.[0];

  return (
    <div ref={ref} className={`relative ${className ?? ''}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-[3.4rem] w-[18.6rem] max-lg:max-w-full items-center gap-[0.8rem] rounded-card border border-line-strong bg-panel px-[0.8rem] text-left hover:border-brand/60"
      >
        <span className="flex h-[2.1rem] w-[2.1rem] items-center justify-center rounded-[0.4rem] bg-brand/20 text-brand-2">
          <ServerCog className="h-[1.15rem] w-[1.15rem]" />
        </span>
        <span className="min-w-0 flex-1 leading-[1.1rem]">
          <span className="block truncate text-[0.84rem] font-semibold text-white uppercase">{current?.name ?? '—'}</span>
          <span className="block truncate text-[0.7rem] text-ink-2">{current?.address ?? t('No server connected')}</span>
        </span>
        <ChevronDown className="h-[1rem] w-[1rem] text-ink-2" />
      </button>
      {open && (
        <div role="listbox" className="absolute top-[3.7rem] right-0 z-40 w-full rounded-[0.5rem] border border-line-strong bg-[#0a1a30] p-[0.3rem] shadow-2xl shadow-black/60">
          {servers?.map((s) => (
            <div key={s.id} role="option" aria-selected aria-label={s.name} className="flex items-center gap-[0.6rem] rounded-[0.35rem] bg-brand/10 px-[0.6rem] py-[0.45rem] text-[0.8rem]">
              <span className={`h-[0.5rem] w-[0.5rem] rounded-full ${s.online ? 'bg-green' : 'bg-red'}`} />
              <span className="min-w-0">
                <span className="block text-white uppercase">{s.name}</span>
                <span className="block truncate text-[0.7rem] text-ink-2">{s.address}</span>
              </span>
            </div>
          ))}
          <p className="px-[0.6rem] py-[0.5rem] text-[0.72rem] text-muted">{t('More servers can be added once remote host agents are supported.')}</p>
        </div>
      )}
    </div>
  );
}
