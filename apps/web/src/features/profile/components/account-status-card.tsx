// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import { Building2, CalendarCheck, Clock3, KeyRound, ShieldCheck, UsersRound, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { roleLabel } from '@/lib/format';
import { formatDate, formatDateTime, longAgo } from '../profile-format';
import { ProfileCard } from './profile-card';
import { t } from '@/lib/i18n';

export function AccountStatusCard({ me, now, className }: { me: Me; now: number; className?: string }) {
  const { user, organization } = me;
  const fmt = user.preferences.dateFormat;
  const rows: [LucideIcon, string, ReactNode][] = [
    [UsersRound, 'Role', roleLabel(me.role)],
    [Building2, 'Organization', [organization.name, organization.tagline].filter(Boolean).join(' ')],
    [CalendarCheck, 'Member Since', formatDate(user.createdAt, fmt, user.timezone)],
    [Clock3, 'Last Login', user.lastLoginAt ? `${formatDateTime(user.lastLoginAt, fmt, user.timezone)} (${longAgo(user.lastLoginAt, now)})` : 'Never'],
    [
      ShieldCheck,
      'Two-Factor Auth',
      user.twoFactorEnabled ? <span key="on" className="font-medium text-green">{t('Enabled')}</span> : <span key="off" className="font-medium text-amber">{t('Not enabled')}</span>,
    ],
    [KeyRound, 'Password', user.passwordChangedAt ? `Last changed ${longAgo(user.passwordChangedAt, now)}` : 'Signs in with SSO'],
  ];
  return (
    <ProfileCard
      title={t('Account Status')}
      className={className}
      action={
        <span className="inline-flex h-[1.75rem] items-center gap-[0.45rem] rounded-[0.35rem] border border-green/30 bg-green/10 px-[0.65rem] text-[0.8rem] text-green">
          <span className="h-[0.5rem] w-[0.5rem] rounded-full bg-green" /> {t('Active')}
        </span>
      }
    >
      <dl className="mt-[0.35rem] flex flex-1 flex-col justify-between pl-[0.3rem]">
        {rows.map(([Icon, label, value]) => (
          <div key={label} className="grid grid-cols-[2rem_11.7rem_minmax(0,1fr)] items-center text-[0.88rem]">
            <Icon className="h-[1rem] w-[1rem] text-ink-2" strokeWidth={1.8} />
            <dt className="text-ink-2">{label}</dt>
            <dd className="truncate text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </ProfileCard>
  );
}
