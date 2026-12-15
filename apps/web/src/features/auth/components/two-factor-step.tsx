// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth-client';
import { t } from '@/lib/i18n';

/**
 * Login › second step for accounts with two-factor authentication: a code from
 * the authenticator app, or one of the one-time backup codes.
 */
export function TwoFactorStep({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const value = code.replace(/\s/g, '');
    if (!value) return setError(backup ? t('Enter a backup code') : t('Enter the 6-digit code'));
    setPending(true);
    const { error: err } = backup
      ? await authClient.twoFactor.verifyBackupCode({ code: value, trustDevice: trust })
      : await authClient.twoFactor.verifyTotp({ code: value, trustDevice: trust });
    setPending(false);
    if (err)
      return setError(
        err.status === 429
          ? t('Too many attempts. Wait a minute and try again.')
          : backup
            ? t('That backup code is not valid (each works once).')
            : t('That code is not valid — check the time on your phone.'),
      );
    onDone();
  }

  const input =
    'h-[3.45rem] w-full rounded-[0.5rem] border border-[#2a3646] bg-[#0b1522] pl-[3.4rem] text-[1.25rem] tracking-[0.35em] text-ink outline-none placeholder:tracking-normal placeholder:text-[#8390a3] focus:border-brand';
  return (
    <form onSubmit={onSubmit} noValidate className="mt-[2.3rem]">
      <p className="flex items-start gap-[0.6rem] text-[1rem] leading-[1.5rem] text-[#aab6c6]">
        <ShieldCheck className="mt-[0.15rem] h-[1.3rem] w-[1.3rem] shrink-0 text-green" />
        {backup
          ? t('Enter one of your backup codes. Each code works once.')
          : t('Enter the 6-digit code from your authenticator app.')}
      </p>
      <div className="relative mt-[1.2rem]">
        <KeyRound
          className="absolute top-1/2 left-[1.15rem] h-[1.3rem] w-[1.3rem] -translate-y-1/2 text-[#aab6c6]"
          strokeWidth={1.6}
        />
        <input
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- the only field on this step
          autoFocus
          inputMode={backup ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          aria-label={backup ? t('Backup code') : t('Authentication code')}
          placeholder={backup ? t('Backup code') : '123 456'}
          maxLength={backup ? 24 : 7}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className={input}
        />
      </div>
      <label className="mt-[1.1rem] flex cursor-pointer items-center gap-[0.6rem] text-[0.95rem] text-ink">
        <input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} /> {t('Trust this device for 30 days')}
      </label>
      <p role="alert" className="h-[2rem] pt-[0.45rem] text-[0.85rem] text-red">
        {error}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="bg-brand-gradient flex h-[3.56rem] w-full items-center justify-center gap-[0.6rem] rounded-[0.5rem] text-[1.15rem] font-medium text-white disabled:opacity-70"
      >
        {pending ? t('Checking…') : t('Verify')} <ArrowRight className="h-[1.25rem] w-[1.25rem]" />
      </button>
      <div className="mt-[1.1rem] flex justify-between text-[0.95rem]">
        <button
          type="button"
          onClick={() => (setBackup((b) => !b), setCode(''), setError(null))}
          className="text-link hover:underline"
        >
          {backup ? t('Use the authenticator app') : t('Use a backup code')}
        </button>
        <button type="button" onClick={onCancel} className="text-ink-2 hover:text-white">
          {t('Back to sign in')}
        </button>
      </div>
    </form>
  );
}
