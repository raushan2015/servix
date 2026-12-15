// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput } from '@/components/form/fields';
import { useSetJail } from '../../api/actions/use-set-jail';
import { t } from '@/lib/i18n';

/** Switch on one of the jails the Fail2ban configuration already defines. */
export function AddJailDialog({ available, onDone, onClose }: { available: string[]; onDone: (msg: string) => void; onClose: () => void }) {
  const set = useSetJail();
  const [jail, setJail] = useState(available.includes('sshd') ? 'sshd' : (available[0] ?? ''));
  const [error, setError] = useState<string>();
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      await set.mutateAsync({ jail, enabled: true });
      onDone(`The ${jail} jail is on.`);
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={t('Add Jail')}
      subtitle={t("Jails watch a service's log and ban addresses that keep failing. Only jails for services installed here will start.")}
      width="30rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="jail-form" variant="solid" disabled={set.isPending || !jail} className="h-[2.3rem] px-[1.2rem]">
            {set.isPending ? t('Enabling…') : t('Enable Jail')}
          </Button>
        </>
      }
    >
      <form id="jail-form" onSubmit={go}>
        <Field label={t('Jail')} error={error}>
          <SelectInput value={jail} onChange={(e) => setJail(e.target.value)}>
            {available.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </SelectInput>
        </Field>
      </form>
    </Dialog>
  );
}
