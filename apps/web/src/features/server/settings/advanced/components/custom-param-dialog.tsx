// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { t } from '@/lib/i18n';

/** Set any sysctl parameter this kernel has. */
export function CustomParamDialog({ onSave, onClose }: { onSave: (key: string, value: string) => Promise<unknown>; onClose: () => void }) {
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  return (
    <FormDialog id="kernel-param" title={t('Add Kernel Parameter')} subtitle={t('Applied to the running kernel now and kept across reboots.')} submit={t('Apply')} disabled={!key.trim() || !value.trim()} onSubmit={() => onSave(key.trim(), value.trim())} onClose={onClose}>
      <Field label={t('Parameter')} required hint={t('A sysctl name, e.g. net.ipv4.tcp_keepalive_time')}>
        <TextInput value={key} onChange={(e) => setKey(e.target.value)} className="font-mono" />
      </Field>
      <Field label={t('Value')} required>
        <TextInput value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" />
      </Field>
    </FormDialog>
  );
}
