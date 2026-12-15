// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Check, Minus } from 'lucide-react';
import Link from 'next/link';
import { SectionCard } from './section-card';
import { t } from '@/lib/i18n';

/** Login methods and password policy. */
export function AuthenticationSection() {
  const row = (label: string, on: boolean | undefined, note: string) => (
    <li key={label} className="flex items-center justify-between border-b border-line-soft py-[0.55rem] text-[0.84rem]">
      <span className="text-ink">{label}</span>
      <span className={`flex items-center gap-[0.35rem] ${on ? 'text-green' : 'text-ink-2'}`}>
        {on ? <Check className="h-[0.9rem] w-[0.9rem]" /> : <Minus className="h-[0.9rem] w-[0.9rem]" />} {note}
      </span>
    </li>
  );
  return (
    <div className="grid grid-cols-2 gap-[1rem]">
      <SectionCard title={t('Login Methods')}>
        <ul>
          {row(t('Email & password'), true, t('Enabled'))}
          {row(t('API keys (Bearer tsk_…)'), true, t('Enabled'))}
        </ul>
      </SectionCard>
      <SectionCard title={t('Password & Sessions')}>
        <ul>
          {row(t('Minimum length'), true, '8 characters')}
          {row(t('Upper & lower case, number, symbol'), true, t('Required at sign-up'))}
          {row(t('Session lifetime'), true, t('30 days, renewed daily'))}
          {row(t('Rate limiting'), true, '100 auth requests / min')}
          {row(t('Two-factor (authenticator app)'), true, t('Each person: Profile › Security'))}
          {row(t('Passkeys'), true, t('Each person: Profile › Security'))}
        </ul>
        <div className="mt-[0.9rem] flex gap-[0.6rem] text-[0.8rem]">
          <Link href="/profile?tab=sessions" className="text-link hover:underline">
            {t('Manage my sessions')}
          </Link>
          <span className="text-subtle">·</span>
          <Link href="/profile?tab=security" className="text-link hover:underline">
            {t('Change my password')}
          </Link>
        </div>
      </SectionCard>
    </div>
  );
}
