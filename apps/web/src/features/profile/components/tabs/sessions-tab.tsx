// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me } from '@servix/types';
import { LogOut, Monitor, Smartphone } from 'lucide-react';
import { useRevokeOtherSessions } from '../../api/actions/use-revoke-other-sessions';
import { useRevokeSession } from '../../api/actions/use-revoke-session';
import { useSessions } from '../../api/queries';
import { formatDateTime, longAgo } from '../../profile-format';
import { deviceLabel } from '../../user-agent';
import { ProfileCard } from '../profile-card';
import { t } from '@/lib/i18n';

/** Every device signed in to this account; revoke one or all others. */
export function SessionsTabPanel({ me, now }: { me: Me; now: number }) {
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const revokeOthers = useRevokeOtherSessions();
  const list = [...(sessions.data?.sessions ?? [])].sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
  const currentId = sessions.data?.currentId;
  const others = list.filter((s) => s.id !== currentId).length;
  const { dateFormat } = me.user.preferences;

  return (
    <ProfileCard
      title={t('Active Sessions')}
      className="flex-1"
      action={
        <button
          type="button"
          disabled={!others || revokeOthers.isPending}
          onClick={() => revokeOthers.mutate()}
          className="flex h-[2rem] items-center gap-[0.45rem] rounded-[0.35rem] border border-red/60 px-[0.75rem] text-[0.82rem] text-red hover:bg-red/10 disabled:opacity-40"
        >
          <LogOut className="h-[0.9rem] w-[0.9rem]" /> {t('Sign out other devices (')}{others})
        </button>
      }
    >
      <div className="mt-[0.8rem] grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)_7rem] border-b border-line pb-[0.45rem] text-[0.74rem] text-muted uppercase">
        <span>{t('Device')}</span>
        <span>{t('IP address')}</span>
        <span>{t('Signed in')}</span>
        <span>{t('Last active')}</span>
        <span />
      </div>
      <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        {list.map((s) => {
          const d = deviceLabel(s.userAgent);
          const Icon = d.mobile ? Smartphone : Monitor;
          const current = s.id === currentId;
          return (
            <li key={s.id} className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)_7rem] items-center border-b border-line-soft py-[0.65rem] text-[0.86rem]">
              <span className="flex min-w-0 items-center gap-[0.7rem]">
                <span className="flex h-[2.1rem] w-[2.1rem] shrink-0 items-center justify-center rounded-[0.4rem] bg-[#0d2a4f] text-brand-2">
                  <Icon className="h-[1rem] w-[1rem]" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-ink">
                    {t('{browser} on {os}', { browser: d.browser, os: d.os })}
                  </span>
                  {current && <span className="text-[0.74rem] text-green">{t('This device')}</span>}
                </span>
              </span>
              <span className="font-mono text-[0.8rem] text-ink-2">{s.ipAddress || '—'}</span>
              <span className="text-ink-2">{formatDateTime(new Date(s.createdAt).toISOString(), dateFormat, me.user.timezone)}</span>
              <span className="text-ink-2">{current ? t('Now') : longAgo(new Date(s.updatedAt).toISOString(), now)}</span>
              <span className="text-right">
                {!current && (
                  <button
                    type="button"
                    disabled={revoke.isPending}
                    onClick={() => revoke.mutate(s.token)}
                    className="h-[1.9rem] rounded-[0.35rem] border border-line-strong px-[0.7rem] text-[0.8rem] text-ink-2 hover:border-red/60 hover:text-red"
                  >
                    {t('Revoke')}
                  </button>
                )}
              </span>
            </li>
          );
        })}
        {sessions.isError && <li className="py-[1rem] text-[0.85rem] text-red">{sessions.error.message}</li>}
      </ul>
    </ProfileCard>
  );
}
