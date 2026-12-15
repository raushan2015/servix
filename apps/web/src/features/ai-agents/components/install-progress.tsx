// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { RuntimeTask } from '@servix/types';
import { Check, CircleDashed, LoaderCircle, Minus, X } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';

const ICON = {
  pending: <CircleDashed className="h-[0.85rem] w-[0.85rem] text-muted" />,
  running: <LoaderCircle className="h-[0.85rem] w-[0.85rem] animate-spin text-brand-2" />,
  done: <Check className="h-[0.85rem] w-[0.85rem] text-green" />,
  failed: <X className="h-[0.85rem] w-[0.85rem] text-red" />,
  skipped: <Minus className="h-[0.85rem] w-[0.85rem] text-muted" />,
} as const;

/** Steps of an install or an update with its live log (collapsed by default, opened on failure). */
export function InstallProgress({ task }: { task: RuntimeTask }) {
  const [showLog, setShowLog] = useState(false);
  const open = showLog || task.state === 'failed';
  return (
    <div className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[0.6rem]">
      <ul className="space-y-[0.3rem]">
        {task.steps.map((s) => (
          <li key={s.title} className="flex items-start gap-[0.45rem] text-[0.72rem]">
            <span className="mt-[0.1rem] shrink-0">{ICON[s.state]}</span>
            <span className={s.state === 'failed' ? 'text-red' : s.state === 'pending' ? 'text-ink-2' : 'text-ink'}>{s.title}</span>
          </li>
        ))}
      </ul>
      {task.error && <p className="mt-[0.45rem] text-[0.7rem] text-red">{task.error}</p>}
      <button type="button" onClick={() => setShowLog((v) => !v)} className="mt-[0.45rem] text-[0.68rem] text-link hover:underline">
        {open ? t('Hide log') : t('Show log')}
      </button>
      {open && (
        <pre className="scrollbar-thin mt-[0.35rem] max-h-[9rem] overflow-auto rounded-[0.3rem] bg-[#020a14] p-[0.45rem] font-mono text-[0.6rem] leading-[0.85rem] whitespace-pre-wrap text-ink-2">
          {task.log.split('\n').slice(-60).join('\n')}
        </pre>
      )}
    </div>
  );
}
