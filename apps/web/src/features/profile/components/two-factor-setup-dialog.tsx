// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { Dialog } from '@/components/form/dialog';
import { useConfirmTwoFactor, useStartTwoFactor } from '../api/actions/use-two-factor';
import { BackupCodes } from './backup-codes';
import { t } from '@/lib/i18n';

type Step = 'password' | 'scan' | 'codes';

/** Turn on 2FA: confirm the password → scan the QR code → confirm a code → save the backup codes. */
export function TwoFactorSetupDialog({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>('password');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState<{ totpURI: string; backupCodes: string[] } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const start = useStartTwoFactor();
  const confirm = useConfirmTwoFactor();
  const secret = setup ? (new URL(setup.totpURI).searchParams.get('secret') ?? '') : '';

  useEffect(() => {
    if (setup) void QRCode.toString(setup.totpURI, { type: 'svg', margin: 1, width: 200, color: { dark: '#000000', light: '#ffffff' } }).then(setQr);
  }, [setup]);

  const submitPassword = (e: FormEvent) => {
    e.preventDefault();
    start.mutate(password, { onSuccess: (r) => ('totpURI' in r ? (setSetup({ totpURI: r.totpURI, backupCodes: r.backupCodes }), setStep('scan')) : undefined) });
  };
  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    confirm.mutate(code.replace(/\s/g, ''), { onSuccess: () => setStep('codes') });
  };

  return (
    <Dialog
      title={t('Turn on two-factor authentication')}
      subtitle={step === 'password' ? t('Confirm your password to start.') : step === 'scan' ? t('Scan the code with an authenticator app (Google Authenticator, 1Password, Authy, Microsoft Authenticator…).') : t('Two-factor authentication is on.')}
      width="34rem"
      onClose={onClose}
    >
      {step === 'password' && (
        <form onSubmit={submitPassword} className="space-y-[0.9rem]">
          <Field label={t('Password')} error={start.error?.message}>
            <TextInput data-autofocus type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={!!start.error} />
          </Field>
          <button type="submit" disabled={!password || start.isPending} className="h-[2.3rem] rounded-[0.4rem] bg-brand-deep px-[1.1rem] text-[0.85rem] font-medium text-white hover:bg-brand disabled:opacity-50">
            {t('Continue')}
          </button>
        </form>
      )}
      {step === 'scan' && setup && (
        <form onSubmit={submitCode} className="space-y-[0.9rem]">
          <div className="flex items-start gap-[1rem]">
            <div className="h-[12.5rem] w-[12.5rem] max-lg:max-w-full shrink-0 overflow-hidden rounded-[0.5rem] bg-white p-[0.4rem]" aria-label={t('QR code for your authenticator app')} role="img" dangerouslySetInnerHTML={{ __html: qr ?? '' }} />
            <div className="min-w-0 text-[0.8rem] text-ink-2">
              <p>{t("Can't scan? Enter this key in the app:")}</p>
              <p className="mt-[0.4rem] rounded-[0.35rem] border border-line bg-[#020a14] p-[0.5rem] font-mono text-[0.78rem] break-all text-ink select-all">{secret}</p>
              <p className="mt-[0.4rem] text-[0.72rem] text-muted">{t('Time-based (TOTP), 6 digits, 30 seconds.')}</p>
            </div>
          </div>
          <Field label={t('Code from the app')} error={confirm.error ? 'That code is not valid — try the next one.' : undefined}>
            <TextInput data-autofocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123 456" value={code} onChange={(e) => setCode(e.target.value)} invalid={!!confirm.error} />
          </Field>
          <button type="submit" disabled={code.replace(/\s/g, '').length < 6 || confirm.isPending} className="h-[2.3rem] rounded-[0.4rem] bg-brand-deep px-[1.1rem] text-[0.85rem] font-medium text-white hover:bg-brand disabled:opacity-50">
            {t('Turn on')}
          </button>
        </form>
      )}
      {step === 'codes' && setup && (
        <div className="space-y-[1rem]">
          <BackupCodes codes={setup.backupCodes} />
          <button type="button" onClick={onClose} className="h-[2.3rem] rounded-[0.4rem] bg-brand-deep px-[1.1rem] text-[0.85rem] font-medium text-white hover:bg-brand">
            {t('I saved them')}
          </button>
        </div>
      )}
    </Dialog>
  );
}
