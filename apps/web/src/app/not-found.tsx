// Author: RAUSHAN KUMAR CHAUDHARY
import { Logo } from '@servix/ui';
import Link from 'next/link';
import { t } from '@/lib/i18n';

export default function NotFound() {
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-[1.5rem] text-center">
      <Logo size="lg" />
      <p className="text-[1.1rem] text-ink-2">{t('This page does not exist.')}</p>
      <Link href="/server" className="text-link hover:underline">
        {t('Back to the dashboard')}
      </Link>
    </div>
  );
}
