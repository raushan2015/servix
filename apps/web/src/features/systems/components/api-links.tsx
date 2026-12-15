// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { BookOpen, ChevronDown, FileJson, HeartPulse } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { t } from '@/lib/i18n';

/** "API docs" split button — opens the API docs (Swagger UI); the menu lists the API's other entry points. */
export function ApiLinks() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const item = 'flex items-center gap-[0.6rem] rounded-[0.35rem] px-[0.7rem] py-[0.5rem] text-[0.82rem] text-ink hover:bg-white/5';
  return (
    <div ref={ref} className="relative flex h-[2.45rem] overflow-hidden rounded-[0.4rem] border border-brand/70 bg-[#0d3a8a] shadow-[0_0_1rem_rgba(30,107,255,0.25)]">
      <a href="/api/docs" target="_blank" rel="noreferrer" className="flex items-center gap-[0.55rem] px-[0.95rem] text-[0.85rem] font-medium text-white hover:bg-white/5">
        <BookOpen className="h-[1rem] w-[1rem]" /> {t('API docs')}
      </a>
      <button type="button" aria-label={t('More API links')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="border-l border-brand/50 px-[0.7rem] text-white hover:bg-white/5">
        <ChevronDown className="h-[1rem] w-[1rem]" />
      </button>
      {open && (
        <div role="menu" className="fixed z-50 mt-[2.7rem] w-[15rem] max-lg:max-w-full rounded-[0.5rem] border border-line-strong bg-[#0a1a30] p-[0.3rem] shadow-2xl shadow-black/60">
          <a role="menuitem" href="/api/docs-json" target="_blank" rel="noreferrer" className={item}>
            <FileJson className="h-[0.95rem] w-[0.95rem] text-ink-2" /> {t('OpenAPI document (JSON)')}
          </a>
          <a role="menuitem" href="/api/v1/health/ready" target="_blank" rel="noreferrer" className={item}>
            <HeartPulse className="h-[0.95rem] w-[0.95rem] text-ink-2" /> {t('Readiness check (JSON)')}
          </a>
        </div>
      )}
    </div>
  );
}
