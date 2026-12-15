// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { serverApiOptional } from '@/lib/server-api';
import Link from 'next/link';
import { Suspense } from 'react';
import { BarChart3, Cloud, Server, ShieldCheck, type LucideIcon } from 'lucide-react';
import { LanguageSelect } from '@/features/auth/components/language-select';
import { requestLanguage } from '@/lib/i18n/server';
import { LoginForm } from '@/features/auth/components/login-form';
import { t as tr, tk } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Sign in' };

const FEATURES: { icon: LucideIcon; title: string[]; sub: string; stacked?: boolean }[] = [
  { icon: Server, title: [tk('Server Control')], get sub() { return tr('In Your Browser'); }, stacked: true },
  { icon: BarChart3, title: [tk('AI Assistant'), tk('Built In')], get sub() { return tr('Ask, and It Is Done'); } },
  { icon: ShieldCheck, title: [tk('Secure'), tk('& Compliant')], get sub() { return tr('Built for Enterprise'); } },
  { icon: Cloud, title: [tk('Anywhere'), tk('Access')], get sub() { return tr('Web • Mobile • Global'); } },
];

/** docs/design/mockups/login-page.PNG */
export default async function LoginPage() {
  // Already signed in with a *valid* session → straight to the office.
  if (await serverApiOptional('/me')) redirect('/');
  // A new install has no account yet: it starts with Create Account.
  if ((await serverApiOptional<{ firstRun: boolean }>('/onboarding/status'))?.firstRun) redirect('/register');

  return (
    <div className="grid min-h-dvh lg:h-dvh lg:grid-cols-[59.6875rem_minmax(0,1fr)]">
      {/* Hero */}
      <div className="relative hidden overflow-hidden lg:block">
        <img src="/images/auth/login-hero.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-left-top" />
        <div className="absolute inset-x-0 bottom-0 h-[11rem] bg-gradient-to-t from-[#050b16]/85 to-transparent" />
        <ul className="absolute right-[0.5rem] bottom-[3.6rem] left-[4.7rem] grid grid-cols-[9.8rem_14.4rem_14.25rem_1fr]">
          {FEATURES.map(({ icon: Icon, title, sub, stacked }, i) => (
            <li
              key={sub}
              className={
                'flex text-[0.78rem] ' +
                (stacked ? 'flex-col gap-[0.75rem]' : 'gap-[1.2rem] pt-[0.1rem] pl-[2.25rem]') +
                (i > 0 ? ' border-l border-white/15' : '')
              }
            >
              <Icon className={`${stacked ? 'h-[2.2rem] w-[2.2rem]' : 'mt-[0.1rem] h-[2rem] w-[2rem]'} shrink-0 text-ink-2`} strokeWidth={1.3} />
              <div className={stacked ? '' : 'pt-[0.5rem]'}>
                <p className="leading-[1.2rem] tracking-[0.02em] text-white uppercase">
                  {title.map((t) => (
                    <span key={t} className="block">
                      {tr(t)}
                    </span>
                  ))}
                </p>
                <p className="mt-[0.35rem] text-ink-2">{sub}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Sign-in panel */}
      <div className="relative flex flex-col bg-[#0b1420] px-[1.25rem] lg:pr-[1.8rem] lg:pl-[2.375rem]">
        <div className="flex h-[5.2rem] items-center justify-end pr-[0.9rem]">
          <LanguageSelect current={await requestLanguage()} />
        </div>
        <Suspense>
          <LoginForm />
        </Suspense>
        <footer className="mt-auto flex h-[4.3rem] items-center pl-[0.4rem] text-[0.85rem] text-ink-2 lg:mt-0 lg:flex-1 lg:items-end lg:pb-[2.35rem]">
          <nav aria-label={tr('Legal')} className="flex items-center gap-[0.8rem]">
            {['Privacy', 'Terms', 'Help', 'Contact'].map((l, i) => (
              <span key={l} className="flex items-center gap-[0.8rem]">
                {i > 0 && <span className="text-subtle">|</span>}
                <Link href={`/${l.toLowerCase()}`} className="hover:text-ink">
                  {l}
                </Link>
              </span>
            ))}
          </nav>
          <span className="ml-auto text-[0.8rem] text-subtle">{process.env.NEXT_PUBLIC_APP_VERSION}</span>
        </footer>
      </div>
    </div>
  );
}
