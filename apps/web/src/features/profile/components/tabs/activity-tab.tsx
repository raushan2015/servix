// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me } from '@servix/types';
import { History } from 'lucide-react';
import { useMyActivity } from '../../api/queries';
import { formatDateTime, longAgo } from '../../profile-format';
import { ProfileCard } from '../profile-card';
import { t } from '@/lib/i18n';

const VERB_COLOR: Record<string, string> = {
  created: 'bg-green',
  completed: 'bg-green',
  moved: 'bg-blue',
  updated: 'bg-brand-2',
  scheduled: 'bg-purple',
  archived: 'bg-amber',
  deleted: 'bg-red',
  revoked: 'bg-red',
};

/** Everything this user did in the organization, newest first. */
export function ActivityTabPanel({ me, now }: { me: Me; now: number }) {
  const activity = useMyActivity(me.user.id);
  const items = activity.data?.data ?? [];
  return (
    <ProfileCard title={t('My Activity')} className="flex-1" action={<span className="text-[0.8rem] text-muted">{t('Last {length} actions', { length: items.length })}</span>}>
      <ol className="scrollbar-thin mt-[0.7rem] min-h-0 flex-1 overflow-y-auto">
        {items.map((a) => (
          <li key={a.id} className="grid grid-cols-[1.4rem_minmax(0,1fr)_12rem_6.5rem] max-lg:min-w-[28rem] items-center border-b border-line-soft py-[0.6rem] text-[0.86rem]">
            <span className={`h-[0.55rem] w-[0.55rem] rounded-full ${VERB_COLOR[a.verb] ?? 'bg-muted'}`} />
            <span className="truncate text-ink">{a.message}</span>
            <span className="text-ink-2">{formatDateTime(a.createdAt, me.user.preferences.dateFormat, me.user.timezone)}</span>
            <span className="text-right text-muted">{longAgo(a.createdAt, now)}</span>
          </li>
        ))}
        {activity.isSuccess && !items.length && (
          <li className="flex flex-col items-center py-[3rem] text-[0.86rem] text-ink-2">
            <History className="mb-[0.6rem] h-[1.6rem] w-[1.6rem] text-muted" /> {t('Nothing yet — your actions across Servix will show here.')}
          </li>
        )}
      </ol>
    </ProfileCard>
  );
}
