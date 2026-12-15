// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetTrafficPoint } from '@servix/types';
import { TimeSeries } from '@/components/charts/time-series';
import { bits } from '../net-format';
import { t } from '@/lib/i18n';

/** A round axis top above the peak (in bits/s: 1/2/5 × 10^n). */
function niceMax(bytesPerSec: number): number {
  const b = Math.max(bytesPerSec * 8, 8000);
  const p = 10 ** Math.floor(Math.log10(b));
  const m = [1, 2, 5, 10].find((x) => x * p >= b)! * p;
  return m / 8;
}

/** Live Traffic (Last 1 Hour): download and upload of one interface. */
export function TrafficChart({ points }: { points: NetTrafficPoint[] }) {
  const max = niceMax(Math.max(0, ...points.map((p) => Math.max(p.rx, p.tx))));
  return (
    <div className="flex h-full min-h-0 flex-col max-lg:h-[11rem] max-lg:shrink-0 rounded-[0.4rem] border border-line bg-[#06142c] px-[0.6rem] pt-[0.5rem] pb-[1.5rem]">
      <div className="flex items-center justify-between">
        <p className="text-[0.74rem] text-white">{t('Live Traffic (Last 1 Hour)')}</p>
      </div>
      <div className="mt-[0.2rem] flex justify-end gap-[1.2rem] text-[0.64rem] text-ink-2">
        <span className="inline-flex items-center gap-[0.35rem]">
          <span className="h-[0.5rem] w-[0.5rem] rounded-[0.1rem] bg-[#2b8dff]" />
          {t('Download')}
        </span>
        <span className="inline-flex items-center gap-[0.35rem]">
          <span className="h-[0.5rem] w-[0.5rem] rounded-[0.1rem] bg-[#b04dff]" />
          {t('Upload')}
        </span>
      </div>
      <TimeSeries
        className="mt-[0.5rem] ml-[2.4rem] min-h-0 flex-1"
        times={points.map((p) => p.t)}
        series={[
          { key: 'rx', color: '#2b8dff', values: points.map((p) => p.rx), area: true },
          { key: 'tx', color: '#b04dff', values: points.map((p) => p.tx) },
        ]}
        max={max}
        yLabel={(v) => (v ? bits(v) : '0')}
        label={t('Download and upload over the last hour')}
        ticks={6}
      />
    </div>
  );
}
