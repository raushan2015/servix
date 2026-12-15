// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useFeedback } from '../../use-feedback';
import { reportTo } from '../pool-format';
import { t as tr } from '@/lib/i18n';

/** "X is not installed on this server" with the button that installs it. */
export function PoolInstallPrompt({ text, label, pending, install, onTask }: { text: string; label: string; pending: boolean; install: () => Promise<HostTask>; onTask: (t: HostTask) => void }) {
  const fb = useFeedback();
  return (
    <div className="flex items-center gap-[0.8rem] rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-[0.8rem] text-ink-2">
      <span className="min-w-0 flex-1">{text}</span>
      <Btn variant="primary" disabled={pending} onClick={() => install().then(onTask).catch(reportTo(fb.setError, tr('The installation could not start')))}>
        {label}
      </Btn>
    </div>
  );
}
