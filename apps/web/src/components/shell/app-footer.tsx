// Author: RAUSHAN KUMAR CHAUDHARY
import { LogoMark } from '@servix/ui';
import Link from 'next/link';
import { t, tk } from '@/lib/i18n';

export function AppFooter({ status = t('All Systems Operational') }: { status?: string }) {
  return (
    <footer className="flex items-center border-t border-[#0a1729] bg-footer px-[1.1rem] text-[0.75rem] text-muted max-lg:flex-wrap max-lg:gap-y-[0.4rem] max-lg:py-[0.7rem] lg:h-full">
      <LogoMark className="h-[1rem] w-[1rem]" glow={false} />
      <span className="ml-[0.45rem] font-brand text-[0.78rem] font-bold tracking-[0.02em] text-ink">{t('SERVIX by TECHSHAN')}</span>
      <span className="mx-[1rem] text-subtle">|</span>
      <span>{t('Your Server, Your Control')}</span>
      <span className="ml-auto flex items-center gap-[0.45rem] text-ink-2">
        <span className="h-[0.45rem] w-[0.45rem] rounded-full bg-green" /> {status}
      </span>
      <nav aria-label={t('Legal')} className="flex items-center">
        {[tk('Privacy'), tk('Terms'), tk('Help')].map((l) => (
          <span key={l} className="flex items-center">
            <span className="mx-[1.3rem] text-subtle">|</span>
            <Link href={`/${l.toLowerCase()}`} className="hover:text-ink">
              {t(l)}
            </Link>
          </span>
        ))}
      </nav>
      <span className="mx-[1.3rem] text-subtle">|</span>
      <span>{process.env.NEXT_PUBLIC_APP_VERSION}</span>
    </footer>
  );
}
