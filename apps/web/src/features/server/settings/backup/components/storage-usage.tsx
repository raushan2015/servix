// Author: RAUSHAN KUMAR CHAUDHARY
import { ShieldCheck } from 'lucide-react';
import type { BackupOverviewData } from '@servix/types';
import { Panel } from '@/features/server/settings/components/panel';
import { t } from '@/lib/i18n';

export function StorageUsage({ usage }: { usage: BackupOverviewData['storageUsage'] }) {
  let currentOffset = 100;
  
  return (
    <Panel icon={ShieldCheck} title={t('Storage Usage')} className="h-full min-h-0">
      <div className="flex h-full min-h-0 items-center justify-center gap-[1.4rem] px-[1.2rem] pb-[0.6rem]">
        {/* Sized by the panel's height, so the ring never grows over the title. */}
        <div className="relative aspect-square h-full max-h-[8.5rem] shrink-0">
          <svg viewBox="0 0 42 42" className="h-full w-full rotate-[-90deg]">
            <circle cx="21" cy="21" r="15.91549430918954" fill="transparent" stroke="rgba(255,255,255,0.05)" strokeWidth="6" />
            {usage.categories.map((c) => {
              const dash = c.percentage;
              const offset = currentOffset;
              currentOffset -= dash;
              return (
                <circle
                  key={c.name}
                  cx="21"
                  cy="21"
                  r="15.91549430918954"
                  fill="transparent"
                  stroke={c.color}
                  strokeWidth="6"
                  strokeDasharray={`${dash} ${100 - dash}`}
                  strokeDashoffset={offset}
                  className="transition-all duration-500"
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[0.86rem] font-semibold whitespace-nowrap text-white leading-none">{usage.totalSize}</span>
            <span className="text-[0.66rem] text-ink-2 mt-[0.3rem]">{t('Backup disk')}</span>
          </div>
        </div>

        <div className="flex flex-col gap-[0.7rem]">
          {usage.categories.map((c) => (
            <div key={c.name} className="flex items-center gap-[0.6rem] text-[0.75rem] whitespace-nowrap">
              <div className="h-[0.6rem] w-[0.6rem] shrink-0 rounded-[0.15rem]" style={{ backgroundColor: c.color }} />
              <div className="min-w-[3.2rem] text-white">{c.name}</div>
              <div className="text-white font-medium">{c.size}</div>
              <div className="text-ink-2">({c.percentage.toFixed(1)}%)</div>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}
