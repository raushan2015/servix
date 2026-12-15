// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me, MePreferences } from '@servix/types';
import { AlertTriangle, BellRing, Mail, type LucideIcon } from 'lucide-react';
import { useNotifications } from '@/features/notifications/api/queries';
import { useUpdatePreferences } from '../../api/actions/use-update-preferences';
import { ProfileCard } from '../profile-card';
import { TelegramRow } from '../telegram-row';
import { ToggleRow } from '../toggle-row';
import { t, tk } from '@/lib/i18n';

type Key = keyof Pick<MePreferences, 'notifyEmail' | 'notifySystemAlerts'>;

const TOPICS: [Key, LucideIcon, string, string][] = [
  ['notifySystemAlerts', AlertTriangle, tk('System alerts'), tk('Service outages, failed jobs and security events')],
];

/** Channels + topics. Unset preferences default to on. */
export function NotificationsTabPanel({ me }: { me: Me }) {
  const update = useUpdatePreferences();
  const feed = useNotifications();
  const emailReady = feed.data?.emailConfigured ?? true;
  const p = me.user.preferences;
  const on = (k: Key) => p[k] ?? true;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,0.957fr)_minmax(0,1fr)] gap-[0.95rem]">
      <ProfileCard title={t('Channels')}>
        <div className="mt-[1rem] flex flex-col gap-[0.6rem]">
          <ToggleRow icon={BellRing} title={t('In-app notifications')} sub={t('The bell in the top bar — always on')} checked disabled onChange={() => undefined} />
          <ToggleRow icon={Mail} title={t('Email')} sub={emailReady ? t('Sent to {email}', { email: me.user.email }) : t('Email delivery is not set up on this server yet (SMTP)')} checked={on('notifyEmail')} onChange={(v) => update.mutate({ notifyEmail: v })} />
          <TelegramRow channel={p.telegram} />
        </div>
      </ProfileCard>
      <ProfileCard title={t('Notify me about')}>
        <div className="mt-[1rem] flex flex-col gap-[0.6rem]">
          {TOPICS.map(([key, icon, title, sub]) => (
            <ToggleRow key={key} icon={icon} title={t(title)} sub={t(sub)} checked={on(key)} onChange={(v) => update.mutate({ [key]: v })} />
          ))}
        </div>
        <p className="mt-[0.8rem] text-[0.74rem] text-muted">{t('Security notices (a new passkey, two-factor turned off) always reach you.')}</p>
        {update.isError && <p className="mt-[0.8rem] text-[0.8rem] text-red">{t('Could not save — try again.')}</p>}
      </ProfileCard>
    </div>
  );
}
