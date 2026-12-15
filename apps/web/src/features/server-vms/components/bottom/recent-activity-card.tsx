// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmActivity } from '@servix/types';
import {
  Camera,
  Network,
  Play,
  Plus,
  RotateCw,
  Square,
  Activity,
  type LucideIcon,
} from 'lucide-react';
import { ago } from '../../vm-format';
import { t } from '@/lib/i18n';

const LOOK: Record<VmActivity['kind'], [LucideIcon, string]> = {
  start: [Play, 'bg-green/85'],
  stop: [Square, 'bg-red/85'],
  restart: [RotateCw, 'bg-brand'],
  snapshot: [Camera, 'bg-brand-deep'],
  network: [Network, 'bg-brand'],
  create: [Plus, 'bg-purple/85'],
  other: [Activity, 'bg-subtle'],
};

/** Starts, stops, restarts and snapshots, newest first. */
export function RecentActivityCard({
  items,
  now,
  onViewAll,
}: {
  items: VmActivity[];
  now: number;
  onViewAll: () => void;
}) {
  return (
    <section className="flex h-full min-h-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] py-[0.65rem]">
      <header className="mb-[0.35rem] flex items-center">
        <h2 className="mr-auto text-[0.95rem] font-semibold text-white">{t('Recent Activity')}</h2>
        <button
          type="button"
          onClick={onViewAll}
          className="text-[0.74rem] text-brand-2 hover:underline"
        >
          {t('View All')}
        </button>
      </header>
      <ActivityList items={items.slice(0, 5)} now={now} />
    </section>
  );
}

export function ActivityList({ items, now }: { items: VmActivity[]; now: number }) {
  return (
    <ul className="min-h-0 flex-1 space-y-[0.28rem] overflow-hidden">
      {items.map((a) => {
        const [Icon, bg] = LOOK[a.kind];
        return (
          <li key={a.id} className="flex items-center gap-[0.65rem]">
            <span
              className={`flex h-[1.85rem] w-[1.85rem] shrink-0 items-center justify-center rounded-[0.35rem] ${bg}`}
            >
              <Icon className="h-[0.9rem] w-[0.9rem] text-white" />
            </span>
            <span className="min-w-0 flex-1 leading-[0.95rem]">
              <span className="block truncate text-[0.76rem] text-white">{a.title}</span>
              <span className="block truncate text-[0.66rem] text-ink-2">{a.detail}</span>
            </span>
            <span className="shrink-0 text-[0.68rem] text-ink-2">{ago(a.at, now)}</span>
          </li>
        );
      })}
      {!items.length && (
        <li className="py-[1rem] text-center text-[0.78rem] text-ink-2">{t('No VM activity yet.')}</li>
      )}
    </ul>
  );
}
