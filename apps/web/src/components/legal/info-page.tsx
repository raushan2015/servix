// Author: RAUSHAN KUMAR CHAUDHARY
import { Logo } from '@servix/ui';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';

export function InfoPage({
  current,
  title,
  subtitle,
  children,
}: {
  current: 'privacy' | 'terms' | 'data-deletion' | 'help' | 'contact';
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const nav = [
    ['privacy', '/privacy', t('Privacy')],
    ['data-deletion', '/data-deletion', t('Data Deletion')],
    ['terms', '/terms', t('Terms')],
    ['help', '/help', t('Help')],
    ['contact', '/contact', t('Contact')],
  ] as const;

  return (
    <div className="flex min-h-dvh flex-col bg-[#020b18] text-ink">
      <header className="flex h-[3.75rem] shrink-0 items-center justify-between border-b border-line bg-topbar px-[1.25rem] lg:px-[2.5rem]">
        <Link href="/server" aria-label={t('Servix home')}>
          <Logo size="md" />
        </Link>
        <nav aria-label={t('Legal and help')} className="flex items-center gap-[1rem] text-[0.84rem]">
          {nav.map(([key, href, label]) => (
            <Link
              key={key}
              href={href}
              aria-current={current === key ? 'page' : undefined}
              className={current === key ? 'font-medium text-white' : 'text-ink-2 hover:text-white'}
            >
              {label}
            </Link>
          ))}
          <Link
            href="/server"
            className="ml-[0.5rem] inline-flex h-[2.1rem] items-center gap-[0.4rem] rounded-[0.4rem] bg-brand-deep px-[0.9rem] text-[0.8rem] font-medium text-white hover:bg-brand"
          >
            <ArrowLeft className="h-[0.9rem] w-[0.9rem]" />
            {t('Back to the dashboard')}
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[54rem] flex-1 px-[1.25rem] py-[2.5rem]">
        <div className="rounded-card border border-line bg-panel p-[1.75rem] lg:p-[2.25rem]">
          <h1 className="text-[1.65rem] font-bold text-white">{title}</h1>
          <p className="mt-[0.35rem] text-[0.9rem] text-ink-2">{subtitle}</p>
          <div className="mt-[1.6rem] space-y-[1.25rem] text-[0.88rem] leading-[1.55rem] text-ink">{children}</div>
        </div>
      </main>
    </div>
  );
}
