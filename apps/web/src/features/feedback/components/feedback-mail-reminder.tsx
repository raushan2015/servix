// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { MailWarning } from 'lucide-react';
import Link from 'next/link';
import { useMe } from '@/features/profile/api/queries';
import { t } from '@/lib/i18n';

/** Shown in place of the form while this server has no mail server: feedback leaves by email. */
export function FeedbackMailReminder({ onLeave }: { onLeave: () => void }) {
  const canSetUp = useMe().data?.permissions.includes('server:manage') ?? false;
  return (
    <div className="rounded-[0.5rem] border border-amber/30 bg-amber/10 p-[1rem]">
      <div className="flex items-start gap-[0.8rem]">
        <MailWarning className="mt-[0.1rem] h-[1.3rem] w-[1.3rem] shrink-0 text-amber" />
        <div className="min-w-0">
          <p className="text-[0.9rem] font-semibold text-white">{t('Set up your mail server first')}</p>
          <p className="mt-[0.3rem] text-[0.82rem] text-ink-2">{t('Feedback is sent by email through your own mail server (SMTP), and this server has none yet.')}</p>
          {canSetUp ? (
            <Link href="/settings/email-notifications" onClick={onLeave} className="mt-[0.8rem] inline-flex h-[2.2rem] items-center rounded-[0.45rem] bg-brand-deep px-[1rem] text-[0.85rem] font-medium text-white hover:bg-brand">
              {t('Open Email & Notifications')}
            </Link>
          ) : (
            <p className="mt-[0.5rem] text-[0.82rem] text-ink-2">{t('Ask the person who manages this server to enter one under Settings › Email & Notifications.')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
