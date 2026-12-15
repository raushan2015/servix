// Author: RAUSHAN KUMAR CHAUDHARY
'use client';
import type { UpsChartData, UpsChartPoint } from '@servix/types';
import { t } from '@/lib/i18n';
export function RuntimeChartPanel({
  chartData,
  timeRange,
  onTimeRange,
}: {
  chartData: UpsChartData;
  timeRange: string;
  onTimeRange: (range: string) => void;
}) {
  const history = chartData.history;
  const maxRuntime = Math.max(10, ...history.map((p) => p.runtimeMinutes ?? 0));
  const first = Date.parse(history[0]?.time ?? '') || 0;
  const last = Date.parse(history.at(-1)?.time ?? '') || first;
  function path(key: 'batteryPercent' | 'runtimeMinutes', max: number) {
    let gap = true;
    let previousTime = first;
    return history
      .map((p: UpsChartPoint) => {
        const n = p[key];
        const sampleTime = Date.parse(p.time);
        if (sampleTime - previousTime > 120_000) gap = true;
        previousTime = sampleTime;
        if (n === null) {
          gap = true;
          return '';
        }
        const command = gap ? 'M' : 'L';
        gap = false;
        return `${command}${30 + ((Date.parse(p.time) - first) / (last - first || 1)) * 300},${120 - (Math.min(max, Math.max(0, n)) / max) * 100}`;
      })
      .join(' ');
  }
  const hasData = history.some((p) => p.batteryPercent !== null || p.runtimeMinutes !== null);
  return (
    <div className="min-w-0 space-y-3 rounded-lg border border-line bg-surface-1 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{t('Battery Charge & Runtime')}</h3>
        <select
          value={timeRange}
          onChange={(e) => onTimeRange(e.target.value)}
          aria-label={t('Select time range')}
          className="rounded border border-line bg-surface-2 px-2 py-1 text-xs"
        >
          <option value="1h">{t('Last 1 Hour')}</option>
          <option value="6h">{t('Last 6 Hours')}</option>
          <option value="24h">{t('Last 24 Hours')}</option>
          <option value="7d">{t('Last 7 Days')}</option>
        </select>
      </div>
      <p className="text-xs">
        <span className="text-emerald-400">{t('Battery Charge (%)')}</span> ·{' '}
        <span className="text-blue-400">
          {t('Runtime (Minutes)')} (0–{Math.ceil(maxRuntime)})
        </span>
      </p>
      {!hasData || history.length < 2 ? (
        <p className="py-12 text-center text-sm text-ink-3">
          {t('Collecting history. Samples are recorded once per minute.')}
        </p>
      ) : (
        <>
          <svg
            viewBox="0 0 360 140"
            className="h-40 w-full"
            role="img"
            aria-label={t('Recorded battery charge and runtime history')}
          >
            {[0, 25, 50, 75, 100].map((n) => (
              <g key={n}>
                <line
                  x1="30"
                  y1={120 - n}
                  x2="330"
                  y2={120 - n}
                  stroke="currentColor"
                  className="text-line"
                  strokeDasharray="2 2"
                />
                <text x="0" y={123 - n} className="fill-ink-3 text-[9px]">
                  {n}%
                </text>
              </g>
            ))}
            <path d={path('batteryPercent', 100)} fill="none" stroke="#10b981" strokeWidth="2" />
            <path
              d={path('runtimeMinutes', maxRuntime)}
              fill="none"
              stroke="#3b82f6"
              strokeWidth="2"
            />
          </svg>
          <div className="flex justify-between gap-2 text-xs text-ink-3">
            <span>{new Date(first).toLocaleString()}</span>
            <span>{new Date(last).toLocaleString()}</span>
          </div>
        </>
      )}
      <p className="text-xs text-ink-3">
        {t('History begins when monitoring starts. Gaps indicate unavailable readings.')}
      </p>
    </div>
  );
}
