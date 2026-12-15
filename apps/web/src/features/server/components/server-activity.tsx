// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostActivityItem } from '@servix/types';
import { Container, FileClock, HardDrive, LogIn, Package, Power, ShieldAlert, Wifi, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { useServerActivity } from '../api/queries';
import { dateTime } from '../server-format';
import { Card } from './card';
import { t } from '@/lib/i18n';

const ICON: Record<HostActivityItem['kind'], [LucideIcon, string]> = {
  boot: [Power, 'bg-brand/25 text-brand-2'],
  docker: [Container, 'bg-brand/25 text-brand-2'],
  storage: [HardDrive, 'bg-brand/25 text-brand-2'],
  login: [LogIn, 'bg-brand/25 text-brand-2'],
  login_failed: [ShieldAlert, 'bg-red/20 text-red'],
  update: [Package, 'bg-brand/25 text-brand-2'],
  network: [Wifi, 'bg-brand/25 text-brand-2'],
};

function Rows({ items }: { items: HostActivityItem[] }) {
  return (
    <ul className="space-y-[0.28rem]">
      {items.map((a) => {
        const [Icon, tone] = ICON[a.kind];
        return (
          <li key={a.id} className="grid grid-cols-[1.8rem_minmax(0,1fr)_6.6rem] items-start gap-[0.55rem]">
            <span className={`mt-[0.1rem] flex h-[1.45rem] w-[1.45rem] items-center justify-center rounded-[0.35rem] ${tone}`}>
              <Icon className="h-[0.85rem] w-[0.85rem]" />
            </span>
            <span className="min-w-0 leading-[0.95rem]">
              <span className={`block truncate text-[0.76rem] ${a.kind === 'login_failed' ? 'text-red' : 'text-white'}`}>{a.title}</span>
              {a.detail && (
                <span className="block truncate text-[0.66rem] text-ink-2" title={a.detail}>
                  {a.detail}
                </span>
              )}
            </span>
            <span className="text-right text-[0.66rem] text-ink-2">{dateTime(a.at)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** From the host's own logs: boot, Docker, SSH logins, package updates. */
export function ServerActivity() {
  const [all, setAll] = useState(false);
  const recent = useServerActivity(6);
  // Six rows as in the mockup; the rest is one click away.
  const more = useServerActivity(40);
  return (
    <Card
      icon={FileClock}
      title={t('Recent Server Activity')}
      action={
        <button type="button" onClick={() => setAll(true)} className="text-[0.78rem] text-link hover:underline">
          {t('View All')}
        </button>
      }
    >
      <div className="mt-[0.45rem] min-h-0 flex-1 overflow-hidden">{recent.data ? <Rows items={recent.data} /> : <p className="text-[0.76rem] text-muted">{t('Loading…')}</p>}</div>
      {all && (
        <Dialog title={t('Server Activity')} subtitle={t('Last 24 hours (updates: 7 days)')} width="40rem" onClose={() => setAll(false)}>
          {more.data ? <Rows items={more.data} /> : <p className="text-ink-2">{t('Loading…')}</p>}
        </Dialog>
      )}
    </Card>
  );
}
