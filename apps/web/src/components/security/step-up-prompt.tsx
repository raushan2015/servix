// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { TextInput } from '@/components/form/fields';
import { api, ApiError } from '@/lib/api';
import { onStepUpRequest } from '@/lib/step-up';
import { t } from '@/lib/i18n';

type Pending = Parameters<Parameters<typeof onStepUpRequest>[0]>[0];

/** "Confirm your password" — unlocks high-risk server actions for 3 hours. */
export function StepUpPrompt() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => onStepUpRequest(setPending), []);
  if (!pending) return null;

  const close = (ok: boolean) => {
    if (ok) pending.resolve();
    else pending.reject(new Error('Cancelled'));
    setPending(null);
    setPassword('');
    setError(undefined);
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/me/step-up', { method: 'POST', body: JSON.stringify({ password }) });
      close(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Could not confirm'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={t("Confirm it's you")}
      subtitle={t("This changes your server. Enter your password — you won't be asked again for 3 hours.")}
      width="28rem"
      onClose={() => close(false)}
      footer={
        <>
          <Button onClick={() => close(false)} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="step-up" variant="solid" disabled={busy || !password} className="h-[2.3rem] px-[1.2rem]">
            <ShieldCheck className="h-[1rem] w-[1rem]" /> {busy ? t('Checking…') : t('Confirm')}
          </Button>
        </>
      }
    >
      <form id="step-up" onSubmit={onSubmit}>
        <label htmlFor="step-up-password" className="block text-[0.8rem] text-ink-2">
          {t('Password')}
        </label>
        <TextInput id="step-up-password" data-autofocus type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={!!error} className="mt-[0.35rem]" />
        {error && (
          <p role="alert" className="mt-[0.5rem] text-[0.8rem] text-red">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
