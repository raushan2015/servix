// Author: RAUSHAN KUMAR CHAUDHARY
import { Logo } from '@servix/ui';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { serverApiOptional } from '@/lib/server-api';
import { Cloud, Globe2, Headphones, Lock, Rocket, Server, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import { LanguageSelect } from '@/features/auth/components/language-select';
import { requestLanguage } from '@/lib/i18n/server';
import { RegisterForm } from '@/features/auth/components/register-form';
import { t, tk } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Create your account' };

const FEATURES: [LucideIcon, string, string][] = [
  [Rocket, tk('Free & Open Source'), tk('AGPL-3.0-only licensed with full access to every feature')],
  [Server, tk('Server Management'), tk('Docker, VMs, files, storage and more')],
  [Users, tk('AI Assistant'), tk('Ask in your own words, it manages the server')],
  [ShieldCheck, tk('Runs on Your Server'), tk('Your data stays on it')],
  [Globe2, tk('Work Anywhere'), tk('From any browser, on your phone too')],
];

const TRUST: [LucideIcon, string][] = [
  [Lock, tk('Self-Hosted')],
  [ShieldCheck, tk('Your Data Stays With You')],
  [Cloud, tk('Open Source')],
  [Headphones, tk('Email Support')],
];

/** docs/design/mockups/register-page.PNG */
export default async function RegisterPage() {
  // Already signed in with a *valid* session → straight to the office.
  if (await serverApiOptional('/me')) redirect('/');
  // Only a new install registers: afterwards the administrator adds people, and this page has nothing to offer.
  if (!(await serverApiOptional<{ firstRun: boolean }>('/onboarding/status'))?.firstRun) redirect('/login');

  return (
    <div className="grid min-h-dvh lg:h-dvh lg:grid-cols-[42.8125rem_minmax(0,1fr)]">
      {/* Hero */}
      <div
        className="relative hidden overflow-hidden bg-cover bg-left-top lg:block"
        style={{ backgroundImage: "url('/images/auth/register-hero.jpg')" }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-[23rem] bg-gradient-to-r from-[#020b18]/92 via-[#020b18]/78 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[14rem] bg-gradient-to-t from-[#020b18]/95 via-[#020b18]/75 to-transparent"
        />
        <div className="relative z-10">
          <div className="absolute top-[2.2rem] left-[3.6rem]">
            <Logo size="ml" />
            <p className="mt-[1.55rem] text-[0.9rem] tracking-[0.34em] text-ink">{t('PEOPLE + AI + PURPOSE')}</p>
          </div>
          <p className="absolute top-[2.3rem] left-[27rem] w-[5.7rem] text-right text-[1.2rem] leading-[1.56rem] font-light text-ink-2">
            {t('A smarter tomorrow, together.')}
          </p>
          <div className="absolute top-[9.4rem] left-[3.6rem] max-w-[18.5rem]">
            <h1 className="text-[2.25rem] leading-[2.6rem] font-bold tracking-[-0.01em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
              {t('Manage Your Server,')}
              <br />
              {t('With an')} <span className="text-link">{t('AI Assistant')}</span>
            </h1>
            <p className="mt-[1rem] text-[0.98rem] leading-[1.42rem] text-ink-2 drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)]">
              {t('Create your administrator account to manage your server. Free and open source, for personal or business use.')}
            </p>
            <ul className="mt-[1.6rem] space-y-[1.25rem]">
              {FEATURES.map(([Icon, title, sub]) => (
                <li key={title} className="flex items-center gap-[1.1rem]">
                  <Icon className="h-[2.1rem] w-[2.1rem] shrink-0 text-link" strokeWidth={1.4} />
                  <span>
                    <span className="block text-[0.95rem] font-medium text-white">{t(title)}</span>
                    <span className="mt-[0.15rem] block text-[0.76rem] text-ink-2">{t(sub)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <figure className="absolute bottom-[1.9rem] left-[3.5rem] z-10 rounded-[0.5rem] bg-[#020b18]/75 px-[0.9rem] py-[0.65rem] backdrop-blur-[3px]">
          <blockquote className="text-[1.08rem] leading-[1.45rem] font-light text-white italic">
            {t('“Humans set the vision.')}
            <br />
            {t(' AI multiplies the possibilities.”')}
          </blockquote>
          <figcaption className="mt-[0.65rem] pl-[8.8rem] text-[0.8rem] tracking-[0.12em] text-ink-2">{t('— Servix')}</figcaption>
        </figure>
      </div>

      {/* Form side */}
      <div className="flex min-h-0 flex-col bg-[#011021] px-[1rem] lg:px-[1.44rem]">
        <div className="flex h-[4.1rem] shrink-0 items-center justify-end gap-[2.6rem] pr-[0.6rem]">
          <LanguageSelect current={await requestLanguage()} />
        </div>
        <RegisterForm />
        <ul className="flex h-[4.4rem] shrink-0 items-center justify-around text-[0.85rem] text-ink lg:mt-auto">
          {TRUST.map(([Icon, label]) => (
            <li key={label} className="flex items-center gap-[0.8rem]">
              <Icon className="h-[1.35rem] w-[1.35rem]" strokeWidth={1.5} />
              {t(label)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
