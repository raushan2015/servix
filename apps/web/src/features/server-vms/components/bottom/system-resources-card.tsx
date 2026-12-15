// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmSummary } from '@servix/types';
import { Cpu } from 'lucide-react';
import { Sparkline } from '@/components/charts/sparkline';
import { useServerHistory } from '@/features/server/api/queries';
import { pct, size } from '../../vm-format';
import { t } from '@/lib/i18n';

function Ring({ value, color }: { value: number; color: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 40 40" className="h-[2.4rem] w-[2.4rem] shrink-0" aria-hidden>
      <circle cx="20" cy="20" r={r} fill="none" stroke="#1d2f4a" strokeWidth="5" />
      <circle
        cx="20"
        cy="20"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${(value / 100) * c} ${c}`}
        transform="rotate(-90 20 20)"
      />
    </svg>
  );
}

function Row({
  label,
  value,
  right,
  color,
  values,
  max,
}: {
  label: string;
  value: number;
  right: string;
  color: string;
  values: number[];
  max?: number;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-nowrap items-center gap-[0.7rem] rounded-[0.45rem] border border-line bg-panel-2/50 px-[0.6rem] max-lg:h-[4.6rem] max-lg:flex-none">
      <Ring value={value} color={color} />
      <div className="w-[3.2rem] shrink-0">
        <p className="text-[0.72rem] text-ink">{label}</p>
        <p className="text-[1.05rem] font-semibold text-white">{value}%</p>
      </div>
      <div className="flex h-full min-w-0 flex-1 flex-col py-[0.45rem]">
        <p className="text-right text-[0.66rem] text-ink-2">{right}</p>
        <Sparkline
          className="min-h-0 w-full flex-1"
          values={values}
          color={color}
          max={max}
          label={t('{label} history', { label })}
        />
      </div>
    </div>
  );
}

/** Host CPU / memory / storage with the last hour of samples. */
export function SystemResourcesCard({ summary: s }: { summary?: VmSummary }) {
  const { data } = useServerHistory('1h');
  const pts = data?.points ?? [];
  const storage = pct(s?.host.storageUsed, s?.host.storageTotal);
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] py-[0.7rem]">
      <header className="mb-[0.6rem] flex items-center gap-[0.6rem]">
        <Cpu className="h-[1.1rem] w-[1.1rem] text-ink" />
        <h2 className="mr-auto text-[0.95rem] font-semibold text-white">{t('System Resources')}</h2>
        <span className="flex items-center gap-[0.35rem] text-[0.72rem] text-green">
          <span className="h-[0.5rem] w-[0.5rem] animate-pulse rounded-full bg-green" /> {t('Live')}
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-[0.5rem]">
        <Row
          label={t('CPU')}
          value={Math.round(s?.host.cpuPct ?? 0)}
          right={s ? `${s.host.cores} Cores / ${s.host.threads} Threads` : ''}
          color="#1e8bff"
          values={pts.map((p) => p.cpu)}
          max={100}
        />
        <Row
          label={t('Memory')}
          value={pct(s?.host.memUsed, s?.host.memTotal)}
          right={s ? `${size(s.host.memUsed)} / ${size(s.host.memTotal, 0)}` : ''}
          color="#a855f7"
          values={pts.map((p) => p.mem)}
          max={100}
        />
        <Row
          label={t('Storage')}
          value={storage}
          right={s ? `${size(s.host.storageUsed)} / ${size(s.host.storageTotal)}` : ''}
          color="#22c55e"
          values={pts.map((p) => p.diskRead + p.diskWrite)}
        />
      </div>
    </section>
  );
}
