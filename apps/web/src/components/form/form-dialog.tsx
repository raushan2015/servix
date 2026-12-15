// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Dialog } from '@/components/form/dialog';
import { t } from '@/lib/i18n';

/** Dialog around one form: submit runs `onSubmit`, errors show inline, success closes. */
export function FormDialog({
  id,
  title,
  subtitle,
  submit,
  danger,
  disabled,
  width = '32rem',
  onSubmit,
  onClose,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  submit: string;
  danger?: boolean;
  disabled?: boolean;
  width?: string;
  onSubmit: () => Promise<unknown>;
  onClose: () => void;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function go(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit();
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
      width={width}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <button type="submit" form={id} disabled={busy || disabled} className={`h-[2.3rem] rounded-[0.45rem] px-[1.2rem] text-[0.85rem] font-medium text-white disabled:opacity-50 ${danger ? 'bg-red hover:brightness-110' : 'bg-brand-deep hover:bg-brand'}`}>
            {busy ? t('Working…') : submit}
          </button>
        </>
      }
    >
      <form id={id} onSubmit={go} className="space-y-[0.9rem]">
        {children}
        {error && (
          <p role="alert" className="rounded-[0.4rem] border border-red/30 bg-red/10 px-[0.7rem] py-[0.45rem] text-[0.8rem] text-red">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
