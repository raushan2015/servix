// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostCpu, HostHistory } from '@servix/types';
import { Cpu } from 'lucide-react';
import { Card } from './card';
import { TimeSeries } from '@/components/charts/time-series';
import { t } from '@/lib/i18n';

/**
 * Last 20 minutes of the 1-hour history, counted back from its newest sample.
 * Counting from the clock dropped a sample between the server's render and the
 * browser's, which broke hydration about one page load in four.
 */
export const recent = (h: HostHistory | undefined, minutes = 20) => {
  const points = h?.points ?? [];
  const last = points[points.length - 1];
  if (!last) return points;
  const from = Date.parse(last.t) - minutes * 60_000;
  return points.filter((p) => Date.parse(p.t) >= from);
};

export function CpuCard({ cpu, history, onMore }: { cpu: HostCpu; history?: HostHistory; onMore: () => void }) {
  const pts = recent(history);
  return (
    <Card icon={Cpu} title={t('CPU')} onMore={onMore}>
      <div className="mt-[0.55rem] flex gap-[1.3rem]">
        <div className="w-[5.8rem] shrink-0 pl-[0.2rem]">
          <p className="text-[2.2rem] leading-[2.4rem] font-bold text-white">{Math.round(cpu.usagePct)}%</p>
          <p className="text-[0.8rem] text-ink-2">{t('Usage')}</p>
        </div>
        <div className="min-w-0 flex-1 text-[0.78rem]">
          <p className="truncate font-medium text-white" title={cpu.model}>
            {cpu.model}
          </p>
          <p className="text-ink">
            {t('{cores} Cores / {threads} Threads', { cores: cpu.cores, threads: cpu.threads })}
          </p>
          <div className="mt-[0.55rem] grid grid-cols-2 gap-[0.4rem]">
            <div>
              <p className="text-[0.9rem] text-white">{cpu.frequencyMhz ? t('{v1} GHz', { v1: (cpu.frequencyMhz / 1000).toFixed(1) }) : '—'}</p>
              <p className="text-[0.66rem] text-ink-2">{t('Current Frequency')}</p>
            </div>
            <div>
              <p className="text-[0.9rem] text-white">{cpu.temperatureC == null ? '—' : `${cpu.temperatureC}°C`}</p>
              <p className="text-[0.66rem] text-ink-2">{t('Temperature')}</p>
            </div>
          </div>
        </div>
      </div>
      <TimeSeries
        className="mt-[0.9rem] mr-[0.3rem] mb-[1.45rem] ml-[2.3rem] min-h-0 flex-1 max-lg:min-h-[7rem]"
        label={t('CPU usage, last 20 minutes')}
        times={pts.map((p) => p.t)}
        series={[{ key: 'cpu', color: '#2f84fc', values: pts.map((p) => p.cpu), area: true }]}
        max={100}
        yLabel={(v) => `${Math.round(v)}%`}
      />
    </Card>
  );
}
