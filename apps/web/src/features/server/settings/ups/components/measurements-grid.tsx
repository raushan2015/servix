// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Activity, Gauge, Thermometer, Zap } from 'lucide-react';
import type { UpsMeasurements } from '@servix/types';
import { t } from '@/lib/i18n';

export function MeasurementsGrid({ m }: { m: UpsMeasurements }) {
  const items = [
    {
      label: t('Input Voltage'),
      value: `${m.inputVoltage ?? '—'} V`,
      icon: Zap,
      color: 'text-cyan-400 bg-cyan-500/10',
    },
    {
      label: t('Output Voltage'),
      value: `${m.outputVoltage ?? '—'} V`,
      icon: Zap,
      color: 'text-blue-400 bg-blue-500/10',
    },
    {
      label: t('Input Frequency'),
      value: `${m.inputFrequency?.toFixed(1) ?? '—'} Hz`,
      icon: Activity,
      color: 'text-cyan-400 bg-cyan-500/10',
    },
    {
      label: t('Output Frequency'),
      value: `${m.outputFrequency?.toFixed(1) ?? '—'} Hz`,
      icon: Activity,
      color: 'text-blue-400 bg-blue-500/10',
    },
    {
      label: t('Load'),
      value: `${m.loadPercent ?? '—'}%`,
      icon: Gauge,
      color: 'text-amber-400 bg-amber-500/10',
    },
    {
      label: t('Output Power'),
      value: `${m.outputPowerWatts ?? '—'} W`,
      icon: Zap,
      color: 'text-orange-400 bg-orange-500/10',
    },
    {
      label: t('Apparent Power'),
      value: `${m.apparentPowerVA ?? '—'} VA`,
      icon: Activity,
      color: 'text-teal-400 bg-teal-500/10',
    },
    {
      label: t('Power Factor'),
      value: m.powerFactor?.toFixed(2) ?? '—',
      icon: Gauge,
      color: 'text-cyan-400 bg-cyan-500/10',
    },
    {
      label: t('Temperature'),
      value: `${m.temperatureCelsius ?? '—'} °C`,
      icon: Thermometer,
      color: 'text-rose-400 bg-rose-500/10',
    },
  ];

  return (
    <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-1 p-3.5 shadow-sm">
      <div className="flex items-center justify-between border-b border-line/50 pb-2">
        <h3 className="text-[0.78rem] font-medium text-ink">{t('Current Measurements')}</h3>
        <span className="inline-flex items-center gap-1 text-[0.72rem] font-medium text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          {m.powerSource === 'Unknown' ? t('Unavailable') : t('Live')}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="flex flex-col justify-between rounded border border-line/50 bg-surface-2/40 p-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[0.66rem] text-ink-3">{item.label}</span>
                <div className={`flex h-5 w-5 items-center justify-center rounded ${item.color}`}>
                  <Icon className="h-3 w-3" />
                </div>
              </div>
              <div className="mt-1 text-[0.84rem] font-bold text-ink">{item.value}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
