// Author: RAUSHAN KUMAR CHAUDHARY
'use client';
import { useState } from 'react';
import type { UpsDeviceDetail, UpsEvent, UpsQuickActionPayload } from '@servix/types';
import { t } from '@/lib/i18n';
import { DeviceOverviewGauges } from './device-overview-gauges';
import { DeviceSpecsCard } from './device-specs-card';
import { MeasurementsGrid } from './measurements-grid';
import { QuickActionsPanel } from './quick-actions-panel';
import { RecentEventsCard } from './recent-events-card';
import { RuntimeChartPanel } from './runtime-chart-panel';
const tabs = [
  'Overview',
  'Monitoring',
  'Configuration',
  'Battery',
  'Outlets',
  'Shutdown',
  'Events',
  'Logs',
] as const;
export function DeviceDetail({
  selectedDevice: d,
  recentEvents,
  onAction,
  isActionPending,
  onConfigure,
  canManage,
  canOperate,
  timeRange,
  onTimeRange,
  shutdownDelay,
}: {
  selectedDevice: UpsDeviceDetail;
  recentEvents: UpsEvent[];
  onAction: (action: UpsQuickActionPayload) => void;
  isActionPending: boolean;
  onConfigure: () => void;
  canManage: boolean;
  canOperate: boolean;
  timeRange: string;
  onTimeRange: (range: string) => void;
  shutdownDelay: number;
}) {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Overview');
  const commands = (
    <QuickActionsPanel
      device={d}
      onAction={onAction}
      isPending={isActionPending}
      canOperate={canOperate}
    />
  );
  return (
    <div className="min-w-0 space-y-4 rounded-lg border border-line bg-surface-1/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-ink">
            {d.name}{' '}
            <span
              className={`ml-2 text-xs ${d.status === 'Online' ? 'text-emerald-400' : 'text-amber-400'}`}
            >
              {d.status}
            </span>
          </h2>
          <p className="break-all text-xs text-ink-3">{d.subtitle}</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={onConfigure}
            className="rounded border border-line px-3 py-1.5 text-sm"
          >
            {t('Configure')}
          </button>
        )}
      </div>
      <div
        className="flex gap-1 overflow-x-auto border-b border-line pb-2"
        aria-label={t('UPS details')}
      >
        {tabs.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === tab}
            onClick={() => setTab(name)}
            className={`rounded px-3 py-1.5 text-xs ${name === tab ? 'bg-primary-600/20 text-primary-300' : 'text-ink-3'}`}
          >
            {t(name)}
          </button>
        ))}
      </div>
      {tab === 'Overview' && (
        <>
          <div className="grid min-w-0 gap-3 xl:grid-cols-2">
            <DeviceOverviewGauges m={d.measurements} />
            <RuntimeChartPanel
              chartData={d.charts}
              timeRange={timeRange}
              onTimeRange={onTimeRange}
            />
          </div>
          <div className="grid min-w-0 gap-3 xl:grid-cols-2">
            <DeviceSpecsCard specs={d.specs} />
            <RecentEventsCard events={recentEvents.slice(0, 8)} />
          </div>
          {commands}
        </>
      )}
      {tab === 'Monitoring' && (
        <>
          <MeasurementsGrid m={d.measurements} />
          <div className="max-h-96 overflow-auto rounded border border-line p-3">
            <h3 className="mb-2 text-sm font-medium">{t('Reported NUT Variables')}</h3>
            <dl className="space-y-1 font-mono text-xs">
              {Object.entries(d.variables).map(([key, value]) => (
                <div
                  key={key}
                  className="flex flex-wrap justify-between gap-3 border-b border-line/30 py-1"
                >
                  <dt>{key}</dt>
                  <dd className="break-all">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </>
      )}
      {tab === 'Configuration' && (
        <>
          <DeviceSpecsCard specs={d.specs} />
          <p className="text-sm text-ink-3">
            {t(
              'Communication drivers are configured on the NUT server. Use Configure to edit the label, command credentials and shutdown protection.',
            )}
          </p>
        </>
      )}
      {tab === 'Battery' && (
        <>
          <DeviceOverviewGauges m={d.measurements} />
          <dl className="space-y-2 text-sm">
            {[
              'battery.type',
              'battery.date',
              'battery.mfr.date',
              'battery.voltage',
              'battery.temperature',
              'ups.test.result',
            ].map((key) => (
              <div key={key} className="flex justify-between gap-2">
                <dt>{key}</dt>
                <dd>{d.variables[key] ?? '—'}</dd>
              </div>
            ))}
          </dl>
          {commands}
        </>
      )}
      {tab === 'Outlets' && (
        <>
          <p className="text-sm text-ink-3">
            {t('Only outlet variables and commands advertised by the UPS are shown.')}
          </p>
          <dl className="space-y-2 text-sm">
            {Object.entries(d.variables)
              .filter(([key]) => key.startsWith('outlet.'))
              .map(([key, value]) => (
                <div key={key} className="flex justify-between gap-2">
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
          {commands}
        </>
      )}
      {tab === 'Shutdown' && (
        <div className="space-y-3 text-sm">
          <h3 className="font-semibold">
            {t('Automatic Shutdown Protection')}:{' '}
            {d.config.shutdownEnabled ? t('Enabled') : t('Disabled')}
          </h3>
          <p>
            {t(
              'On battery: shutdown at or below {charge}% charge or {runtime} minutes remaining, or when NUT reports low battery.',
              {
                charge: d.config.shutdownBatteryThreshold,
                runtime: d.config.shutdownRuntimeThreshold,
              },
            )}
          </p>
          <p>{t('Shutdown delay: {seconds} seconds.', { seconds: shutdownDelay })}</p>
          {d.shutdownPendingSince && (
            <p role="alert" className="text-amber-400">
              {t('Shutdown countdown started:')} {new Date(d.shutdownPendingSince).toLocaleString()}
            </p>
          )}
          <p className="text-ink-3">
            {t(
              'The host agent monitors while this page is closed. It requests operating-system shutdown; your host services handle containers, VMs and filesystems. Communication loss or restored power cancels the countdown.',
            )}
          </p>
          <button
            type="button"
            disabled={!canOperate || isActionPending}
            onClick={() => onAction({ action: 'graceful_shutdown', deviceId: d.id })}
            className="rounded border border-red/40 px-3 py-2 text-red disabled:opacity-40"
          >
            {t('Shut Down Host')}
          </button>
        </div>
      )}
      {tab === 'Events' && <RecentEventsCard events={recentEvents} />}
      {tab === 'Logs' && (
        <div className="space-y-3">
          <p className="text-sm text-ink-3">
            {t('Recorded status changes and accepted commands from the Servix UPS monitor.')}
          </p>
          <button
            type="button"
            disabled={!canOperate || isActionPending}
            onClick={() => onAction({ action: 'view_logs', deviceId: d.id })}
            className="rounded border border-line px-3 py-2 text-sm disabled:opacity-40"
          >
            {t('View Logs')}
          </button>
        </div>
      )}
    </div>
  );
}
