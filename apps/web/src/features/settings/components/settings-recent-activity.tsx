// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SettingsActivityRow } from '@servix/types';
import { Box, Database, KeyRound, Settings, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { timeAgo } from '@/lib/format';
import { useSettingsActivity } from '../api/queries';
import { t } from '@/lib/i18n';

const LOOK: Record<SettingsActivityRow['kind'], [LucideIcon, string]> = {
  settings: [Settings, 'bg-[#1e3a5f] text-ink'],
  user: [Users, 'bg-green/20 text-green'],
  module: [Box, 'bg-brand/25 text-brand-2'],
  backup: [Database, 'bg-green/20 text-green'],
  key: [KeyRound, 'bg-white/10 text-ink'],
  security: [ShieldCheck, 'bg-purple/20 text-purple'],
};

export function SettingsRecentActivity({ now }: { now: number }) {
  const { data } = useSettingsActivity(5);
  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-card border border-line bg-panel px-[1rem] pt-[0.85rem]">
      <header className="flex items-center justify-between">
        <h2 className="text-[0.95rem] font-semibold text-white">{t('Recent Activity')}</h2>
        <Link href="/settings/audit-logs" className="text-[0.76rem] text-link hover:underline">
          {t('View All')}
        </Link>
      </header>
      <ul className="mt-[0.6rem] space-y-[0.6rem]">
        {data?.map((a) => {
          const [Icon, tone] = LOOK[a.kind];
          return (
            <li key={a.id} className="grid grid-cols-[2rem_minmax(0,1fr)_3.4rem] items-center gap-[0.6rem]">
              <span className={`flex h-[1.9rem] w-[1.9rem] items-center justify-center rounded-[0.4rem] ${tone}`}>
                <Icon className="h-[0.95rem] w-[0.95rem]" />
              </span>
              <span className="min-w-0 leading-[1rem]">
                <span className="block truncate text-[0.78rem] text-white">{a.title}</span>
                {a.detail && <span className="block truncate text-[0.68rem] text-ink-2">{a.detail}</span>}
              </span>
              <span className="self-start text-right text-[0.7rem] text-ink-2" suppressHydrationWarning>{timeAgo(a.createdAt, now)}</span>
            </li>
          );
        })}
        {data?.length === 0 && <li className="text-[0.76rem] text-muted">{t('No configuration changes yet.')}</li>}
      </ul>
    </section>
  );
}
