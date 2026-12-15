// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import { ChevronRight, Clock3, KeyRound, Monitor, Waypoints, type LucideIcon } from 'lucide-react';
import { formatDateTime, longAgo } from '../profile-format';
import type { ProfileTab } from '../profile-tabs';
import { ProfileCard } from './profile-card';
import { t } from '@/lib/i18n';

/** Security › Sign-in overview with shortcuts to Sessions and API Access. */
export function SignInSummaryCard({
  me,
  now,
  sessions,
  apiKeys,
  onOpen,
  className,
}: {
  me: Me;
  now: number;
  sessions?: number;
  apiKeys?: number;
  onOpen: (tab: ProfileTab) => void;
  className?: string;
}) {
  const { user } = me;
  const rows: [LucideIcon, string, string, ProfileTab | null][] = [
    [Clock3, 'Last Login', user.lastLoginAt ? `${formatDateTime(user.lastLoginAt, user.preferences.dateFormat, user.timezone)} (${longAgo(user.lastLoginAt, now)})` : 'Never', null],
    [KeyRound, 'Password', user.passwordChangedAt ? `Last changed ${longAgo(user.passwordChangedAt, now)}` : 'Signs in with SSO', null],
    [Monitor, 'Active Sessions', sessions === undefined ? '…' : `${sessions} signed-in device${sessions === 1 ? '' : 's'}`, 'sessions'],
    [Waypoints, 'API Keys', apiKeys === undefined ? '…' : `${apiKeys} active key${apiKeys === 1 ? '' : 's'}`, 'api'],
  ];
  return (
    <ProfileCard title={t('Sign-in & Access')} className={className}>
      <ul className="mt-[0.6rem] flex flex-1 flex-col justify-around">
        {rows.map(([Icon, label, value, tab]) => (
          <li key={label} className="grid grid-cols-[2rem_9rem_minmax(0,1fr)_auto] max-lg:min-w-[23rem] items-center text-[0.88rem]">
            <Icon className="h-[1rem] w-[1rem] text-ink-2" strokeWidth={1.8} />
            <span className="text-ink-2">{label}</span>
            <span className="truncate text-ink">{value}</span>
            {tab ? (
              <button type="button" onClick={() => onOpen(tab)} className="flex items-center text-[0.8rem] text-link hover:underline">
                {t('Manage')} <ChevronRight className="h-[0.9rem] w-[0.9rem]" />
              </button>
            ) : (
              <span />
            )}
          </li>
        ))}
      </ul>
    </ProfileCard>
  );
}
