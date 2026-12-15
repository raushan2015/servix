// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ProcessSignalResult } from '@servix/types';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextInput } from '@/components/form/fields';
import { Btn } from '@/features/server/settings/components/btn';
import { useSignalByName } from '../../api/actions/use-signal-by-name';
import { useSignalProcesses } from '../../api/actions/use-signal-processes';
import { t } from '@/lib/i18n';

/** Kill by Name (every process with that name) or Kill by PID. SIGTERM, or SIGKILL when forced. */
export function KillDialog({ by, onDone, onClose }: { by: 'name' | 'pid'; onDone: (r: ProcessSignalResult) => void; onClose: () => void }) {
  const [value, setValue] = useState('');
  const [force, setForce] = useState(false);
  const [error, setError] = useState<string>();
  const byName = useSignalByName();
  const byPid = useSignalProcesses();
  const pending = byName.isPending || byPid.isPending;
  const pids = value.split(/[\s,]+/).filter(Boolean).map(Number);
  const valid = by === 'name' ? value.trim().length > 0 : pids.length > 0 && pids.every((n) => Number.isInteger(n) && n > 1);
  const submit = async () => {
    setError(undefined);
    try {
      const signal = force ? 'KILL' : 'TERM';
      const r = by === 'name' ? await byName.mutateAsync({ name: value.trim(), signal }) : await byPid.mutateAsync({ pids, signal });
      onDone(r);
      onClose();
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
    }
  };
  return (
    <Dialog
      title={by === 'name' ? t('Kill by Name') : t('Kill by PID')}
      subtitle={by === 'name' ? t('Signals every process whose name matches exactly (like pkill -x).') : t('One or more process ids, separated by spaces or commas.')}
      width="30rem"
      onClose={onClose}
      footer={
        <>
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn variant="danger" size="md" disabled={!valid || pending} onClick={() => void submit()}>
            {pending ? t('Sending…') : force ? t('Kill (SIGKILL)') : t('Terminate (SIGTERM)')}
          </Btn>
        </>
      }
    >
      <Field label={by === 'name' ? t('Process name') : 'PID'} error={error}>
        <TextInput value={value} onChange={(e) => setValue(e.target.value)} placeholder={by === 'name' ? 'e.g. python3' : 'e.g. 2187'} data-autofocus />
      </Field>
      <label className="mt-[0.8rem] flex items-center gap-[0.5rem] text-[0.82rem] text-ink">
        <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /> {t('Force (SIGKILL — the process cannot clean up)')}
      </label>
    </Dialog>
  );
}
