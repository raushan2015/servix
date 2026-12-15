// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextInput } from '@/components/form/fields';
import { Btn } from '@/features/server/settings/components/btn';
import { useKernelModule } from '../../api/actions/use-kernel-module';
import { t } from '@/lib/i18n';

/** Load or unload a module by name (modprobe / modprobe -r). */
export function ModuleActionDialog({ initial = '', onDone, onClose }: { initial?: string; onDone: (msg: string) => void; onClose: () => void }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string>();
  const mod = useKernelModule();
  const valid = /^[A-Za-z0-9_-]{1,64}$/.test(name.trim());
  const go = async (action: 'load' | 'unload') => {
    setError(undefined);
    try {
      await mod.mutateAsync({ name: name.trim(), action });
      onDone(`${action === 'load' ? 'Loaded' : 'Unloaded'} ${name.trim()}.`);
      onClose();
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
    }
  };
  return (
    <Dialog
      title={t('Load / Unload Module')}
      subtitle={t('Runs modprobe on the server. Unloading a module that hardware depends on can cut off disks or network.')}
      width="30rem"
      onClose={onClose}
      footer={
        <>
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn variant="danger" size="md" disabled={!valid || mod.isPending} onClick={() => void go('unload')}>
            {t('Unload')}
          </Btn>
          <Btn variant="primary" size="md" disabled={!valid || mod.isPending} onClick={() => void go('load')}>
            {mod.isPending ? t('Working…') : t('Load')}
          </Btn>
        </>
      }
    >
      <Field label={t('Module name')} error={error ?? (name && !valid ? 'Letters, digits, _ and -' : undefined)}>
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. kvm_intel')} data-autofocus />
      </Field>
    </Dialog>
  );
}
