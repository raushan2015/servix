// Author: RAUSHAN KUMAR CHAUDHARY
import type { SystemResources } from '@servix/types';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { GaugeRing } from '@/components/charts/gauge-ring';
import { t } from '@/lib/i18n';

/** CPU · Memory · Disk · Network of the host the API runs on. */
export function InfrastructureResources({ data }: { data?: SystemResources }) {
  return (
    <section className="flex flex-col rounded-card border border-line bg-panel px-[1rem] pt-[0.7rem]">
      <header className="flex items-center justify-between">
        <h2 className="text-[0.85rem] font-medium text-white">{t('Infrastructure Resources')}</h2>
        <span className="flex items-center gap-[0.35rem] text-[0.7rem] text-ink-2">
          <span className="h-[0.5rem] w-[0.5rem] rounded-full bg-green" /> {t('Live')}
        </span>
      </header>
      {data && (
        <div className="mt-[0.5rem] grid flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 text-center">
          {(
            [
              ['CPU', data.cpu.pct, '#22e0a1', `${data.cpu.cores} cores`],
              ['Memory', data.memory.pct, '#2f84fc', `${data.memory.usedGb} / ${data.memory.totalGb} GB`],
              ['Disk', data.disk.pct, '#22e0a1', `${data.disk.usedGb} / ${data.disk.totalGb} GB`],
            ] as const
          ).map(([label, pct, color, sub]) => (
            <div key={label} className="flex flex-col items-center">
              <GaugeRing pct={pct} color={color} label={label} />
              <p className="mt-[0.2rem] text-[0.74rem] text-ink">{label}</p>
              <p className="text-[0.66rem] text-ink-2">{sub}</p>
            </div>
          ))}
          <div className="flex flex-col items-center">
            <GaugeRing pct={data.network.pct} color="#22e0a1" label={t('Network')} />
            <p className="mt-[0.2rem] flex items-center gap-[0.2rem] text-[0.7rem] text-ink">
              <ArrowUp className="h-[0.75rem] w-[0.75rem] text-green" /> {data.network.upMbps} {t('Mbps')}
            </p>
            <p className="flex items-center gap-[0.2rem] text-[0.7rem] text-ink">
              <ArrowDown className="h-[0.75rem] w-[0.75rem] text-purple" /> {data.network.downMbps} {t('Mbps')}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
