// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SystemEventItem } from '@servix/types';
import { Archive, Bot, CircleCheck, Rocket, Send, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { BrandIcon } from '@/components/brand/brand-icon';
import { SystemEventsDialog } from './system-events-dialog';
import { t } from '@/lib/i18n';

const KIND: Record<string, [LucideIcon | 'github', string]> = {
  workflow: [Send, 'bg-brand text-white'],
  alert: [TriangleAlert, 'text-amber'],
  agent: ['github', ''],
  backup: [Archive, 'bg-green/80 text-[#04220f]'],
  deploy: [Rocket, 'bg-green text-[#04220f]'],
  health: [CircleCheck, 'bg-green/80 text-[#04220f]'],
};

/** Timeline of platform events (deploys, backups, alerts, health checks). */
export function RecentSystemActivity({ events, timeZone }: { events?: SystemEventItem[]; timeZone?: string }) {
  const [all, setAll] = useState(false);
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone });
  return (
    <section className="flex min-w-0 flex-col rounded-card border border-line bg-panel px-[1rem] pt-[0.6rem]">
      <header className="flex items-center justify-between">
        <h2 className="text-[0.85rem] font-medium text-white">{t('Recent System Activity')}</h2>
        <button type="button" onClick={() => setAll(true)} className="text-[0.76rem] text-link hover:underline">
          {t('View All')}
        </button>
      </header>
      <ol className="mt-[0.3rem] min-h-0 flex-1 overflow-hidden">
        {events?.map((e) => {
          const [Icon, tone] = KIND[e.kind] ?? [e.severity === 'critical' ? TriangleAlert : Bot, 'text-ink'];
          const warn = e.severity === 'warning' || e.severity === 'critical';
          return (
            <li key={e.id} className="grid grid-cols-[2.6rem_1.6rem_minmax(0,1fr)] items-center py-[0.1rem]">
              {/* The server renders in its own timezone, the browser in the viewer's. */}
              <time className="text-[0.7rem] text-ink-2" dateTime={e.createdAt} suppressHydrationWarning>
                {time.format(new Date(e.createdAt))}
              </time>
              <span className={`flex h-[1.05rem] w-[1.05rem] items-center justify-center rounded-full ${tone}`}>
                {Icon === 'github' ? <BrandIcon brand="github" size="1.05rem" /> : <Icon className={warn ? 'h-[1.05rem] w-[1.05rem] fill-amber text-[#1a1200]' : 'h-[0.7rem] w-[0.7rem]'} strokeWidth={2.4} />}
              </span>
              <span className="min-w-0 leading-[0.8rem]">
                <span className={`block truncate text-[0.7rem] ${warn ? 'text-amber' : 'text-ink'}`}>{e.title}</span>
                {e.detail && <span className="block truncate text-[0.62rem] text-ink-2">{e.detail}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      {all && <SystemEventsDialog onClose={() => setAll(false)} />}
    </section>
  );
}
