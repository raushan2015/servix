// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';

/** Name + one more field (Add Network: subnet, Add Storage: folder). */
export function TwoFieldDialog({
  title,
  subtitle,
  second,
  submit,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle: string;
  second: { label: string; placeholder: string; hint: string; initial: string };
  submit: string;
  onSubmit: (name: string, value: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [value, setValue] = useState(second.initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function go(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(name.trim(), value.trim());
      onClose();
    } catch (err) {
      if (err instanceof Error && err.message !== 'Cancelled') setError(err.message);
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
          <Button
            type="submit"
            form="two-field"
            variant="solid"
            disabled={busy || !name}
            className="h-[2.3rem] px-[1.2rem]"
          >
            {busy ? t('Working…') : submit}
          </Button>
        </>
      }
    >
      <form id="two-field" onSubmit={go} className="space-y-[0.8rem]">
        <Field label={t('Name')} hint={t('Letters, digits, . _ -')}>
          <TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={second.label} hint={second.hint}>
          <TextInput
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={second.placeholder}
            className="font-mono"
          />
        </Field>
        {error && <p className="text-[0.8rem] text-red">{error}</p>}
      </form>
    </Dialog>
  );
}
