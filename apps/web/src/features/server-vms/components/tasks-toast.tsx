// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Loader2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useVmTasks } from '../api/queries';
import { t as tr } from '@/lib/i18n';

/** Background ISO downloads, VM creations and clones in progress, and failures until dismissed (bottom right). */
export function TasksToast() {
  const { data = [] } = useVmTasks();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const shown = data.filter((t) => !hidden.has(t.id) && t.state !== 'done');
  if (!shown.length) return null;
  return (
    <div className="fixed right-[1.2rem] bottom-[3rem] z-50 w-[22rem] space-y-[0.4rem] max-lg:right-[0.6rem] max-lg:bottom-[0.6rem] max-lg:left-[0.6rem] max-lg:w-auto">
      {shown.slice(0, 3).map((t) => (
        <div
          key={t.id}
          role="status"
          className="rounded-[0.5rem] border border-line-strong bg-[#0a1a30] p-[0.7rem] shadow-2xl shadow-black/60"
        >
          <p className="flex items-center gap-[0.5rem] text-[0.8rem] text-white">
            {t.state === 'running' ? (
              <Loader2 className="h-[0.95rem] w-[0.95rem] animate-spin text-brand-2" />
            ) : (
              <XCircle className="h-[0.95rem] w-[0.95rem] text-red" />
            )}
            <span className="mr-auto truncate">{t.title}</span>
            {t.state !== 'running' && (
              <button
                type="button"
                onClick={() => setHidden(new Set([...hidden, t.id]))}
                className="text-[0.7rem] text-ink-2 hover:text-white"
              >
                {tr('Dismiss')}
              </button>
            )}
          </p>
          {t.state === 'running' && (
            <span className="mt-[0.4rem] block h-[0.3rem] rounded-full bg-[#1d2f4a]">
              <span
                className="block h-full rounded-full bg-brand transition-[width]"
                style={{ width: `${t.progress ?? 5}%` }}
              />
            </span>
          )}
          {t.message && (
            <p
              className={`mt-[0.3rem] truncate text-[0.7rem] ${t.state === 'failed' ? 'text-red' : 'text-ink-2'}`}
            >
              {t.message}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
