// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationsOverview } from '@servix/types';
import { Activity, AlertTriangle, CheckCircle2, PlayCircle, Terminal } from 'lucide-react';
import { t } from '@/lib/i18n';

export function AutomationKpiStrip({ overview }: { overview: AutomationsOverview | undefined }) {
  const tiles = [
    {
      label: t('Scripts'),
      value: overview?.totalCount ?? 0,
      sub: overview?.runningCount ? t('{count} running', { count: overview.runningCount }) : t('Managed scripts'),
      icon: Terminal,
      tone: 'text-purple bg-purple/15',
    },
    {
      label: t('Active Schedules'),
      value: overview?.activeCount ?? 0,
      sub: overview?.cronRunning
        ? t('{daemon} active', { daemon: overview.cronDaemon ?? 'cron' })
        : t('Cron inactive'),
      icon: CheckCircle2,
      tone: 'text-green bg-green/15',
    },
    {
      label: t('Runs (24h)'),
      value: overview?.runs24h ?? 0,
      sub: t('{count} succeeded', { count: overview?.success24h ?? 0 }),
      icon: PlayCircle,
      tone: 'text-brand-2 bg-brand/15',
    },
    {
      label: t('Failed (24h)'),
      value: overview?.failed24h ?? 0,
      sub: overview?.failed24h ? t('Needs attention') : t('All healthy'),
      icon: overview?.failed24h ? AlertTriangle : Activity,
      tone: overview?.failed24h ? 'text-red bg-red/15' : 'text-ink-2 bg-panel-3',
    },
  ];

  return (
    <div className="space-y-[0.5rem]">
      <div className="grid grid-cols-2 gap-[0.6rem] lg:grid-cols-4">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div
              key={tile.label}
              className="flex items-center gap-[0.65rem] rounded-[0.55rem] border border-line bg-panel px-[0.8rem] py-[0.55rem]"
            >
              <div className={`flex h-[2rem] w-[2rem] shrink-0 items-center justify-center rounded-[0.45rem] ${tile.tone}`}>
                <Icon className="h-[1.05rem] w-[1.05rem]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-[0.4rem]">
                  <span className="text-[1.05rem] font-semibold text-white tabular-nums">{tile.value}</span>
                  <span className="truncate text-[0.72rem] text-muted">{tile.label}</span>
                </div>
                <p className="truncate text-[0.66rem] text-subtle">{tile.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {overview && !overview.cronRunning && (
        <div
          role="alert"
          className="flex items-center gap-[0.5rem] rounded-[0.45rem] border border-amber/40 bg-amber/10 px-[0.75rem] py-[0.4rem] text-[0.74rem] text-amber"
        >
          <AlertTriangle className="h-[0.95rem] w-[0.95rem] shrink-0" />
          <span>
            {t('No active Linux cron daemon was detected on this server. Scheduled triggers will not fire automatically until cron/crond is started — manual Run Now still works.')}
          </span>
        </div>
      )}
    </div>
  );
}
