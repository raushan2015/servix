// Author: RAUSHAN KUMAR CHAUDHARY
import { ShieldCheck } from 'lucide-react';
import type { BackupOverviewData } from '@servix/types';
import { Panel } from '@/features/server/settings/components/panel';
import { t } from '@/lib/i18n';

export function BackupOverviewChart({ data }: { data: BackupOverviewData['backupChart'] }) {
  const max = Math.max(...data.map((d) => d.full + d.incremental + d.snapshot), 200);
  const yTicks = [200, 150, 100, 50, 0];

  return (
    <Panel icon={ShieldCheck} title={t('Backup Overview')} className="h-full min-h-0">
      <div className="flex items-center justify-between px-[1rem] pt-[0.8rem] pb-[0.4rem]">
        <h3 className="text-[0.75rem] text-ink-2">{t('Backup Size (Last 30 Days)')}</h3>
        <div className="flex gap-[1rem] text-[0.7rem] text-ink-2">
          <div className="flex items-center gap-[0.4rem]">
            <div className="h-[0.5rem] w-[0.5rem] rounded-[0.1rem] bg-brand" /> {t('Full Backup')}
          </div>
          <div className="flex items-center gap-[0.4rem]">
            <div className="h-[0.5rem] w-[0.5rem] rounded-[0.1rem] bg-green-500" /> {t('Incremental')}
          </div>
          <div className="flex items-center gap-[0.4rem]">
            <div className="h-[0.5rem] w-[0.5rem] rounded-[0.1rem] bg-cyan-400" /> {t('Snapshots')}
          </div>
        </div>
      </div>
      
      <div className="relative flex-1 max-lg:min-h-[10rem] px-[1rem] pb-[1.5rem] pt-[1rem]">
        {yTicks.map((tick) => (
          <div
            key={tick}
            className="absolute left-[1rem] right-[1rem] border-t border-white/[0.06]"
            style={{ top: `${10 + (1 - tick / 200) * 80}%` }}
          >
            <span className="absolute left-[-2.2rem] top-[-0.5rem] w-[2rem] text-right text-[0.6rem] text-ink-2">
              {t('{tick} GB', { tick })}
            </span>
          </div>
        ))}
        
        <div className="absolute left-[1rem] right-[1rem] top-[10%] bottom-[10%] flex items-end justify-between gap-[0.2rem]">
          {data.map((d, i) => {
            const total = d.full + d.incremental + d.snapshot;
            const fullPct = (d.full / max) * 100;
            const incPct = (d.incremental / max) * 100;
            const snapPct = (d.snapshot / max) * 100;
            
            // Show only some x-axis labels
            const showLabel = i % Math.max(1, Math.floor(data.length / 6)) === 0;

            return (
              <div key={i} className="relative flex w-full flex-col justify-end group h-full">
                <div className="flex h-full w-full flex-col justify-end">
                  <div className="w-full bg-cyan-400" style={{ height: `${snapPct}%` }} />
                  <div className="w-full bg-green-500" style={{ height: `${incPct}%` }} />
                  <div className="w-full bg-brand" style={{ height: `${fullPct}%` }} />
                </div>
                {showLabel && (
                  <span className="absolute bottom-[-1.5rem] left-1/2 -translate-x-1/2 whitespace-nowrap text-[0.6rem] text-ink-2">
                    {d.date}
                  </span>
                )}
                {/* Tooltip */}
                <div className="absolute bottom-full left-1/2 mb-[0.4rem] hidden -translate-x-1/2 flex-col rounded bg-black/90 p-[0.4rem] text-[0.65rem] text-white backdrop-blur group-hover:flex z-10 w-max border border-white/10">
                  <span className="font-semibold">{d.date}</span>
                  <span className="text-brand">{t('{full} GB Full', { full: d.full })}</span>
                  <span className="text-green-500">{t('{incremental} GB Incr.', { incremental: d.incremental })}</span>
                  <span className="text-cyan-400">{t('{snapshot} GB Snap', { snapshot: d.snapshot })}</span>
                  <span className="mt-[0.2rem] border-t border-white/20 pt-[0.2rem] text-ink-2 font-semibold">{t('{total} GB Total', { total })}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}
