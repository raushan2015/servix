// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Activity, BatteryCharging, Clock, Zap } from 'lucide-react';
import type { UpsMeasurements } from '@servix/types';
import { t } from '@/lib/i18n';

export function DeviceOverviewGauges({ m }: { m: UpsMeasurements }) {
  const subMeasurements = [
    { label: t('Input Voltage'), value: `${m.inputVoltage ?? '—'} V` },
    { label: t('Output Voltage'), value: `${m.outputVoltage ?? '—'} V` },
    { label: t('Input Frequency'), value: `${m.inputFrequency?.toFixed(1) ?? '—'} Hz` },
    { label: t('Output Frequency'), value: `${m.outputFrequency?.toFixed(1) ?? '—'} Hz` },
    { label: t('Output Power'), value: `${m.outputPowerWatts ?? '—'} W` },
    { label: t('Apparent Power'), value: `${m.apparentPowerVA ?? '—'} VA` },
    { label: t('Power Factor'), value: m.powerFactor?.toFixed(2) ?? '—' },
  ];

  return (
    <div className="flex flex-col gap-3">
      {/* 4 Primary Cards in 2x2 Grid */}
      <div className="grid grid-cols-2 gap-3">
        {/* Battery Charge */}
        <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
          <div className="flex items-center gap-2 text-[0.74rem] text-ink-3">
            <BatteryCharging className="h-4 w-4 text-emerald-400" />
            <span>{t('Battery Charge')}</span>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-ink">{m.batteryChargePercent ?? '—'}%</div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${Math.min(100, Math.max(0, m.batteryChargePercent ?? 0))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Estimated Runtime */}
        <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
          <div className="flex items-center gap-2 text-[0.74rem] text-ink-3">
            <Clock className="h-4 w-4 text-amber-400" />
            <span>{t('Estimated Runtime')}</span>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-ink">
              {m.estimatedRuntimeMinutes ?? '—'} min
            </div>
            <span className="text-[0.68rem] text-ink-3">{t('Based on current draw')}</span>
          </div>
        </div>

        {/* Load */}
        <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
          <div className="flex items-center gap-2 text-[0.74rem] text-ink-3">
            <Activity className="h-4 w-4 text-purple-400" />
            <span>{t('Load')}</span>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-ink">{m.loadPercent ?? '—'}%</div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full rounded-full bg-purple-500"
                style={{ width: `${Math.min(100, Math.max(0, m.loadPercent ?? 0))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Power Source */}
        <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
          <div className="flex items-center gap-2 text-[0.74rem] text-ink-3">
            <Zap className="h-4 w-4 text-cyan-400" />
            <span>{t('Power Source')}</span>
          </div>
          <div className="mt-2">
            <div className="flex items-center gap-1.5 text-base font-bold text-cyan-400">
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
              {m.powerSource}
            </div>
            <span className="text-[0.68rem] text-ink-3">{t('Reported by the UPS')}</span>
          </div>
        </div>
      </div>

      {/* Horizontal Strip of Sub-measurements */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 rounded-lg border border-line bg-surface-1 p-2.5 shadow-sm">
        {subMeasurements.map((item) => (
          <div
            key={item.label}
            className="flex flex-col items-center justify-center p-1 text-center"
          >
            <span className="text-[0.66rem] text-ink-3">{item.label}</span>
            <span className="mt-0.5 text-[0.78rem] font-bold text-ink">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
