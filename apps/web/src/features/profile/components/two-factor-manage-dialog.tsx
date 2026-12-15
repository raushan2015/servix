// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState, type FormEvent } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { Dialog } from '@/components/form/dialog';
import { useDisableTwoFactor, useRegenerateBackupCodes } from '../api/actions/use-two-factor';
import { BackupCodes } from './backup-codes';
import { t } from '@/lib/i18n';

/** Password-confirmed 2FA changes: new backup codes, or turning it off. */
export function TwoFactorManageDialog({ action, onClose }: { action: 'codes' | 'disable'; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const disable = useDisableTwoFactor();
  const regenerate = useRegenerateBackupCodes();
  const m = action === 'disable' ? disable : regenerate;
  const codes = regenerate.data?.backupCodes;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (action === 'disable') disable.mutate(password, { onSuccess: onClose });
    else regenerate.mutate(password);
  };
  return (
    <Dialog title={action === 'disable' ? t('Turn off two-factor authentication') : t('New backup codes')} subtitle={action === 'disable' ? t('Your account will only need your password to sign in.') : t('Your old backup codes stop working.')} width="30rem" onClose={onClose}>
      {codes ? (
        <div className="space-y-[1rem]">
          <BackupCodes codes={codes} />
          <button type="button" onClick={onClose} className="h-[2.3rem] rounded-[0.4rem] bg-brand-deep px-[1.1rem] text-[0.85rem] font-medium text-white hover:bg-brand">
            {t('I saved them')}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-[0.9rem]">
          <Field label={t('Password')} error={m.error?.message}>
            <TextInput data-autofocus type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={!!m.error} />
          </Field>
          <button
            type="submit"
            disabled={!password || m.isPending}
            className={`h-[2.3rem] rounded-[0.4rem] px-[1.1rem] text-[0.85rem] font-medium text-white disabled:opacity-50 ${action === 'disable' ? 'bg-red/90 hover:bg-red' : 'bg-brand-deep hover:bg-brand'}`}
          >
            {action === 'disable' ? t('Turn off') : t('Generate new codes')}
          </button>
        </form>
      )}
    </Dialog>
  );
}
