// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostHistory, HostMemory } from '@servix/types';
import { MemoryStick } from 'lucide-react';
import { ramGb } from '../server-format';
import { Card, Dot } from './card';
import { TimeSeries } from '@/components/charts/time-series';
import { recent } from './cpu-card';
import { t } from '@/lib/i18n';

export function MemoryCard({ memory, history, onMore }: { memory: HostMemory; history?: HostHistory; onMore: () => void }) {
  const pts = recent(history);
  const r = 15;
  const c = 2 * Math.PI * r;
  const swapPct = memory.swapTotal ? Math.round((memory.swapUsed / memory.swapTotal) * 100) : 0;
  const tone = memory.pressure === 'high' ? 'red' : memory.pressure === 'moderate' ? 'amber' : memory.pressure === 'low' ? 'green' : 'gray';
  return (
    <Card icon={MemoryStick} title={t('Memory (RAM)')} onMore={onMore}>
      <div className="mt-[0.55rem] flex gap-[1rem]">
        <div className="flex items-center gap-[0.7rem]">
          <svg viewBox="0 0 36 36" className="h-[3.2rem] w-[3.2rem] -rotate-90" aria-hidden="true">
            <circle cx="18" cy="18" r={r} fill="none" stroke="#1d2f4a" strokeWidth="4" />
            <circle cx="18" cy="18" r={r} fill="none" stroke="#17e67f" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(memory.usedPct / 100) * c} ${c}`} />
          </svg>
          <div>
            <p className="text-[1.6rem] leading-[1.8rem] font-bold text-white">{Math.round(memory.usedPct)}%</p>
            <p className="text-[0.78rem] text-ink-2">{t('In Use')}</p>
          </div>
        </div>
        <div className="ml-auto text-[0.78rem] leading-[1.25rem]">
          <p className="font-medium text-white">
            {ramGb(memory.installed ?? memory.total, 0)} {memory.type ?? ''}
          </p>
          <p className="text-ink-2">
            {t('Used:')} <span className="text-ink">{ramGb(memory.used)}</span>
          </p>
          <p className="text-ink-2">
            {t('Free:')} <span className="text-ink">{ramGb(memory.available)}</span>
          </p>
        </div>
      </div>
      <div className="mt-[0.6rem] grid grid-cols-[1fr_auto] gap-x-[1.2rem] text-[0.78rem]">
        <div>
          <p className="text-ink-2">{t('Swap Usage')}</p>
          <p className="flex justify-between text-white">
            <span>
              {ramGb(memory.swapUsed)} / {ramGb(memory.swapTotal, 0)}
            </span>
            <span className="text-ink-2">{swapPct}%</span>
          </p>
          <span className="mt-[0.2rem] block h-[0.35rem] rounded-full bg-[#1d2f4a]">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(swapPct, 2)}%` }} />
          </span>
        </div>
        <div title={memory.pressurePct == null ? undefined : t('PSI some avg10 = {pressurePct}%', { pressurePct: memory.pressurePct })}>
          <p className="text-ink-2">{t('Memory Pressure')}</p>
          <p className="flex items-center gap-[0.4rem] text-white capitalize">
            <Dot tone={tone} /> {memory.pressure}
          </p>
        </div>
      </div>
      <TimeSeries
        className="mt-[0.9rem] mr-[0.3rem] mb-[1.45rem] ml-[2.3rem] min-h-0 flex-1 max-lg:min-h-[7rem]"
        label={t('Memory usage, last 20 minutes')}
        times={pts.map((p) => p.t)}
        series={[{ key: 'mem', color: '#a855f7', values: pts.map((p) => p.mem), area: true }]}
        max={100}
        yLabel={(v) => `${Math.round(v)}%`}
      />
    </Card>
  );
}
