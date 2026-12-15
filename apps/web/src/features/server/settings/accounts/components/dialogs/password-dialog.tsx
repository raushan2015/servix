// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextInput } from '@/components/form/fields';
import { useChangeUserPassword } from '../../api/actions/use-change-user-password';
import { t } from '@/lib/i18n';

/** Set a user's password (it goes straight to chpasswd and is never stored). */
export function PasswordDialog({ user, minLength, onDone, onClose }: { user: string; minLength: number; onDone: (msg: string) => void; onClose: () => void }) {
  const change = useChangeUserPassword();
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [mustChange, setMustChange] = useState(false);
  const [error, setError] = useState<string>();
  const min = Math.max(8, minLength);
  const ok = pw.length >= min && pw === again;
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      await change.mutateAsync({ name: user, password: pw, mustChange });
      onDone(`Password of ${user} changed.`);
      onClose();
    } catch (err) {
      if (!(err instanceof Error && err.message === 'Cancelled')) setError(err instanceof Error ? err.message : t('Failed'));
    }
  };
  return (
    <Dialog
      title={t('Change password — {user}', { user })}
      width="28rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="pw-form" variant="solid" disabled={change.isPending || !ok} className="h-[2.3rem] px-[1.2rem]">
            {change.isPending ? t('Saving…') : t('Change Password')}
          </Button>
        </>
      }
    >
      <form id="pw-form" onSubmit={go} className="space-y-[0.8rem]">
        <Field label={t('New password')} hint={t('At least {min} characters', { min })}>
          <TextInput data-autofocus type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Field label={t('Repeat')} error={again && again !== pw ? 'Does not match' : error}>
          <TextInput type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </Field>
        <label className="flex items-center gap-[0.5rem] text-[0.82rem] text-ink">
          <input type="checkbox" checked={mustChange} onChange={(e) => setMustChange(e.target.checked)} />
          {t('Must choose a new password at next login')}
        </label>
      </form>
    </Dialog>
  );
}
