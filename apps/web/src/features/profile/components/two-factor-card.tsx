// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MeUser } from '@servix/types';
import { ShieldCheck, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { ProfileCard } from './profile-card';
import { TwoFactorManageDialog } from './two-factor-manage-dialog';
import { TwoFactorSetupDialog } from './two-factor-setup-dialog';
import { t } from '@/lib/i18n';

/** Two-factor authentication (authenticator app + backup codes): turn on, new backup codes, turn off. */
export function TwoFactorCard({ user, className }: { user: MeUser; className?: string }) {
  const on = user.twoFactorEnabled;
  const [dialog, setDialog] = useState<'setup' | 'codes' | 'disable' | null>(null);
  const btn = 'h-[2rem] rounded-[0.35rem] px-[0.8rem] text-[0.8rem]';
  return (
    <ProfileCard
      title={t('Two-Factor Authentication')}
      className={className}
      action={
        <span className={`inline-flex h-[1.75rem] items-center gap-[0.45rem] rounded-[0.35rem] border px-[0.65rem] text-[0.8rem] ${on ? 'border-green/30 bg-green/10 text-green' : 'border-amber/30 bg-amber/10 text-amber'}`}>
          <span className={`h-[0.5rem] w-[0.5rem] rounded-full ${on ? 'bg-green' : 'bg-amber'}`} /> {on ? t('Enabled') : t('Not enabled')}
        </span>
      }
    >
      <div className="mt-[0.9rem] flex flex-1 items-start gap-[1rem]">
        <span className={`flex h-[3rem] w-[3rem] shrink-0 items-center justify-center rounded-[0.5rem] ${on ? 'bg-green/10 text-green' : 'bg-amber/10 text-amber'}`}>
          <ShieldCheck className="h-[1.5rem] w-[1.5rem]" strokeWidth={1.7} />
        </span>
        <div className="text-[0.84rem] leading-[1.35rem] text-ink-2">
          <p className="text-ink">{on ? t('Your account asks for a second factor at sign-in.') : t('Protect your account with a second factor at sign-in.')}</p>
          <p className="mt-[0.35rem] flex items-center gap-[0.45rem]">
            <Smartphone className="h-[0.95rem] w-[0.95rem]" /> {t('Authenticator app (TOTP)')}
          </p>
          <div className="mt-[0.8rem] flex flex-wrap gap-[0.5rem]">
            {on ? (
              <>
                <button type="button" onClick={() => setDialog('codes')} className={`${btn} border border-line-strong text-ink hover:border-brand/60`}>
                  {t('New backup codes')}
                </button>
                <button type="button" onClick={() => setDialog('disable')} className={`${btn} border border-red/50 text-red hover:bg-red/10`}>
                  {t('Turn off')}
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setDialog('setup')} className={`${btn} bg-brand-deep font-medium text-white hover:bg-brand`}>
                {t('Set up authenticator app')}
              </button>
            )}
          </div>
        </div>
      </div>
      {dialog === 'setup' && <TwoFactorSetupDialog onClose={() => setDialog(null)} />}
      {(dialog === 'codes' || dialog === 'disable') && <TwoFactorManageDialog action={dialog} onClose={() => setDialog(null)} />}
    </ProfileCard>
  );
}
