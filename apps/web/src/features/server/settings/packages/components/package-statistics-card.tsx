// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { PackagesOverview } from '@servix/types';
import { Panel, PanelHeader } from '@servix/ui';
import { Donut } from '@servix/ui';
import { t } from '@/lib/i18n';

export function PackageStatisticsCard({ data }: { data: PackagesOverview }) {
  const installed = data.installed ?? 0;
  const residual = data.residual ?? 0;
  const available = data.updates.available ?? 0;
  const total = installed + residual + available;

  const segments = [
    { label: t('Installed'), value: installed, color: '#0ea5e9' }, // sky-500
    { label: t('Residual'), value: residual, color: '#d946ef' }, // fuchsia-500
    { label: t('Available'), value: available, color: '#f59e0b' }, // amber-500
  ];

  return (
    <Panel className="flex flex-col p-4">
      <PanelHeader title={t('Package Statistics')} />
      <div className="mt-6 flex items-center justify-between gap-6">
        <div className="h-28 w-28 shrink-0">
          <Donut segments={segments} thickness={16} />
        </div>
        <div className="flex-1 flex flex-col justify-center gap-3">
          {segments.map(s => (
            <div key={s.label} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: s.color }} />
                <span className="text-ink-2">{s.label}</span>
              </div>
              <div className="flex gap-2 text-right">
                <span className="font-medium text-ink w-12">{s.value.toLocaleString()}</span>
                <span className="text-ink-2 w-10 text-xs mt-0.5">({total > 0 ? Math.round((s.value / total) * 100) : 0}%)</span>
              </div>
            </div>
          ))}
          <div className="mt-1 flex items-center justify-between border-t border-line pt-2 text-sm">
            <span className="text-ink-2">{t('Total Packages')}</span>
            <span className="font-semibold text-ink">{total.toLocaleString()}</span>
          </div>
        </div>
      </div>
    </Panel>
  );
}
