// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';

/** One-field dialog (Pull Image, Create Volume, Create Network). */
export function SimpleInputDialog({
  title,
  subtitle,
  label,
  placeholder,
  initial = '',
  submit,
  pending,
  extra,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle?: string;
  label: string;
  placeholder: string;
  initial?: string;
  submit: string;
  pending: string;
  extra?: ReactNode;
  onSubmit: (value: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function go(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(value.trim());
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={title}
      subtitle={subtitle}
      width="30rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="simple-input" variant="solid" disabled={busy || !value.trim()} className="h-[2.3rem] px-[1.2rem]">
            {busy ? pending : submit}
          </Button>
        </>
      }
    >
      <form id="simple-input" onSubmit={go} className="space-y-[0.8rem]">
        <Field label={label} error={error}>
          <TextInput data-autofocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} invalid={!!error} />
        </Field>
        {extra}
      </form>
    </Dialog>
  );
}
