// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetPending } from '@servix/types';
import { ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Btn } from '../../components/btn';
import { t as tr } from '@/lib/i18n';

/** A network change waiting for confirmation, with the time left before the server undoes it. */
export function PendingBar({ p, busy, onKeep, onUndo }: { p: NetPending; busy: boolean; onKeep: () => void; onUndo: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((Date.parse(p.revertAt) - now) / 1000));
  return (
    <div role="status" className="flex items-center gap-[0.7rem] rounded-card border border-amber/50 bg-amber/10 px-[0.8rem] py-[0.45rem] text-[0.78rem] text-amber">
      <ShieldAlert className="h-[1.1rem] w-[1.1rem] shrink-0" />
      <span className="min-w-0 flex-1 truncate">
        {tr('{summary} — undone automatically in {left}s unless kept.', { summary: p.summary, left })}
      </span>
      <Btn size="xs" variant="success" disabled={busy} onClick={onKeep}>
        {tr('Keep')}
      </Btn>
      <Btn size="xs" variant="danger" disabled={busy} onClick={onUndo}>
        {tr('Undo now')}
      </Btn>
    </div>
  );
}
