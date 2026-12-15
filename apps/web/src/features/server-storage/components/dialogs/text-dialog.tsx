// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';

/** One text value that may be empty (drive name, filesystem label). */
export function TextDialog({ title, subtitle, label, initial, placeholder, maxLength, submit, onSubmit, onClose }: { title: string; subtitle?: string; label: string; initial: string; placeholder: string; maxLength: number; submit: string; onSubmit: (v: string) => Promise<unknown>; onClose: () => void }) {
  const [v, setV] = useState(initial);
  return (
    <FormDialog id="storage-text" title={title} subtitle={subtitle} submit={submit} width="28rem" onSubmit={() => onSubmit(v.trim())} onClose={onClose}>
      <Field label={label}>
        <TextInput data-autofocus value={v} maxLength={maxLength} onChange={(e) => setV(e.target.value)} placeholder={placeholder} />
      </Field>
    </FormDialog>
  );
}
