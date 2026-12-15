// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import Link from 'next/link';
import { useMe } from '@/features/profile/api/queries';
import { TelegramRow } from '@/features/profile/components/telegram-row';
import { MailServerCard } from './mail-server-card';
import { SectionCard } from './section-card';
import { t } from '@/lib/i18n';

/**
 * Settings › Email & Notifications: the install's mail server, the signed-in person's Telegram (each person
 * connects a bot of their own — there is no shared one), and where each person chooses what they receive.
 */
export function EmailNotificationsSection() {
  const { data: me } = useMe();
  return (
    <div className="space-y-[1rem]">
      <MailServerCard />
      <SectionCard title={t('Telegram')} className="max-w-[48rem]">
        <p className="mb-[0.8rem] text-[0.84rem] text-ink-2">{t('Your notifications as Telegram messages, and AI Chat from Telegram: the owner of the server writes there what should be done on it. Each person connects a bot of their own, so this is yours alone; the server only calls out to Telegram.')}</p>
        {me && <TelegramRow channel={me.user.preferences.telegram} />}
      </SectionCard>
      <SectionCard title={t('What is sent')} className="max-w-[48rem]">
        <p className="text-[0.84rem] text-ink-2">
          {t("Notifications always arrive in the bell. By email go: a goal's result, a failed agent run, security notices and the weekly digest. Each person turns these on or off under")}{' '}
          <Link href="/profile?tab=notifications" className="text-link hover:underline">
            {t('Profile › Notifications')}
          </Link>
          .
        </p>
      </SectionCard>
    </div>
  );
}
