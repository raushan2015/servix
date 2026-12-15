// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Activity, Battery, Bell, Clock, Database, Layers } from 'lucide-react';
import type { UpsSummary } from '@servix/types';
import { t } from '@/lib/i18n';

export function SummaryCards({ summary }: { summary: UpsSummary }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-[0.7rem]">
      {/* 1. Total UPS Devices */}
      <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-[0.78rem] font-medium text-ink-2">{t('Total UPS Devices')}</span>
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-400">
            <Layers className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <div className="text-xl font-bold tracking-tight text-ink">{summary.totalDevices}</div>
          <div className="mt-0.5 text-[0.72rem] text-ink-3">
            {t('{online} Online • {standby} Standby', {
              online: summary.onlineDevices,
              standby: summary.standbyDevices,
            })}
          </div>
        </div>
      </div>

      {/* 2. On Battery */}
      <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-[0.78rem] font-medium text-ink-2">{t('On Battery')}</span>
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-rose-500/10 text-rose-400">
            <Battery className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <div className="text-xl font-bold tracking-tight text-ink">{summary.onBattery}</div>
          <div className="mt-0.5 text-[0.72rem] text-ink-3">
            {summary.totalDevices > 0 && summary.onUtility === summary.totalDevices
              ? t('All on utility power')
              : t('{count} on utility power', { count: summary.onUtility })}
          </div>
        </div>
      </div>

      {/* 3. Total Load */}
      <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-[0.78rem] font-medium text-ink-2">{t('Total Load')}</span>
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-cyan-500/10 text-cyan-400">
            <Activity className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <div className="text-xl font-bold tracking-tight text-ink">
            {summary.totalLoadPercent ?? '—'}%
          </div>
          <div className="mt-0.5 text-[0.72rem] text-ink-3">
            {t('{used} W / {total} W', {
              used: summary.totalLoadWatts ?? '—',
              total: summary.totalCapacityWatts ?? '—',
            })}
          </div>
        </div>
      </div>

      {/* 4. Estimated Runtime */}
      <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-[0.78rem] font-medium text-ink-2">{t('Estimated Runtime')}</span>
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-500/10 text-blue-400">
            <Clock className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <div className="text-xl font-bold tracking-tight text-ink">
            {summary.estimatedRuntimeMinutes ?? '—'} min
          </div>
          <div className="mt-0.5 text-[0.72rem] text-ink-3">{t('At current load')}</div>
        </div>
      </div>

      {/* 5. Active Alerts */}
      <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-[0.78rem] font-medium text-ink-2">{t('Active Alerts')}</span>
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-400">
            <Bell className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <div className="text-xl font-bold tracking-tight text-ink">
            {summary.activeAlertsCount}
          </div>
          <div className="mt-0.5 text-[0.72rem] text-ink-3">
            {t('{warning} Warning • {critical} Critical', {
              warning: summary.warningAlertsCount,
              critical: summary.criticalAlertsCount,
            })}
          </div>
        </div>
      </div>

      {/* 6. UPS Service */}
      <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-[0.78rem] font-medium text-ink-2">{t('UPS Service')}</span>
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-400">
            <Database className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-2">
          <div
            className={`flex items-center gap-1.5 text-base font-bold ${summary.serviceStatus === 'Running' ? 'text-emerald-400' : 'text-amber-400'}`}
          >
            {summary.serviceStatus}
          </div>
          <div className="mt-0.5 text-[0.72rem] text-ink-3">{summary.serviceVersion}</div>
        </div>
      </div>
    </div>
  );
}
