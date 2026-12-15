// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostProcess } from '@servix/types';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { useReniceProcess } from '../../api/actions/use-renice-process';
import { t } from '@/lib/i18n';

/** Change a process priority: -20 (highest) to 19 (lowest). */
export function ReniceDialog({ p, onDone, onClose }: { p: HostProcess; onDone: (msg: string) => void; onClose: () => void }) {
  const [nice, setNice] = useState(p.nice);
  const [error, setError] = useState<string>();
  const renice = useReniceProcess();
  return (
    <Dialog
      title={t('Change priority — {name} ({pid})', { name: p.name, pid: p.pid })}
      subtitle={t('Lower values get more CPU time. Negative values need root, which the agent has.')}
      width="30rem"
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto truncate text-[0.78rem] text-red">{error}</p>}
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn
            variant="primary"
            size="md"
            disabled={renice.isPending || nice === p.nice}
            onClick={async () => {
              try {
                await renice.mutateAsync({ pid: p.pid, nice });
                onDone(`${p.name} (${p.pid}) now runs at priority ${nice}.`);
                onClose();
              } catch (e) {
                if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
              }
            }}
          >
            {t('Apply')}
          </Btn>
        </>
      }
    >
      <label className="block text-[0.82rem] text-ink">
        {t('Nice value:')} <span className="font-semibold text-white">{nice}</span>
        <input type="range" min={-20} max={19} value={nice} onChange={(e) => setNice(Number(e.target.value))} className="mt-[0.6rem] w-full accent-brand-deep" />
      </label>
      <div className="flex justify-between text-[0.72rem] text-ink-2">
        <span>{t('-20 highest')}</span>
        <span>{t('0 normal')}</span>
        <span>{t('19 lowest')}</span>
      </div>
    </Dialog>
  );
}
