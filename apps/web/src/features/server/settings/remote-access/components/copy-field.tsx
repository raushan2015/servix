// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';

/** Read-only value with a copy button. */
export function CopyField({ value, mono, label }: { value: string; mono?: boolean; label: string }) {
  const [done, setDone] = useState(false);
  const copy = () =>
    void navigator.clipboard?.writeText(value).then(() => {
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    });
  return (
    <div className="flex min-w-0 items-center gap-[0.45rem]">
      <span className={`flex h-[1.6rem] min-w-0 flex-1 items-center truncate rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.55rem] text-[0.74rem] text-white ${mono ? 'font-mono' : ''}`} title={value}>
        {value}
      </span>
      <button type="button" aria-label={t('Copy {label}', { label })} onClick={copy} className="shrink-0 text-ink-2 hover:text-white">
        {done ? <Check className="h-[0.95rem] w-[0.95rem] text-green" /> : <Copy className="h-[0.95rem] w-[0.95rem]" />}
      </button>
    </div>
  );
}
