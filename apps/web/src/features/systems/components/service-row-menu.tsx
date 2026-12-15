// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { HeartPulse, MoreHorizontal, ScrollText, SquareMousePointer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { t } from '@/lib/i18n';

export type ServiceRowAction = 'inspect' | 'logs' | 'health';

/** "…" actions on a services-table row. */
export function ServiceRowMenu({ name, onAction }: { name: string; onAction: (a: ServiceRowAction) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const item = 'flex w-full items-center gap-[0.5rem] rounded-[0.3rem] px-[0.6rem] py-[0.4rem] text-left text-[0.76rem] text-ink hover:bg-white/5';
  const act = (a: ServiceRowAction) => () => {
    setOpen(false);
    onAction(a);
  };
  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-label={t('Actions for {name}', { name })}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className="flex h-[1.05rem] w-[1.6rem] items-center justify-center rounded-[0.25rem] border border-line-strong bg-panel-3 text-ink hover:border-brand/60"
      >
        <MoreHorizontal className="h-[0.8rem] w-[0.8rem]" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-[0.2rem] w-[10rem] rounded-[0.45rem] border border-line-strong bg-[#0a1a30] p-[0.25rem] shadow-xl shadow-black/60">
          <button role="menuitem" type="button" className={item} onClick={act('inspect')}>
            <SquareMousePointer className="h-[0.85rem] w-[0.85rem] text-ink-2" /> {t('Inspect')}
          </button>
          <button role="menuitem" type="button" className={item} onClick={act('logs')}>
            <ScrollText className="h-[0.85rem] w-[0.85rem] text-ink-2" /> {t('View Logs')}
          </button>
          <button role="menuitem" type="button" className={item} onClick={act('health')}>
            <HeartPulse className="h-[0.85rem] w-[0.85rem] text-ink-2" /> {t('Health Check')}
          </button>
        </div>
      )}
    </div>
  );
}
