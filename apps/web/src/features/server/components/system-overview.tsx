// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostSystem } from '@servix/types';
import { Info } from 'lucide-react';
import { uptimeLong } from '../server-format';
import { Card, Dot } from './card';
import { OsLogo } from './os-logo';
import { t } from '@/lib/i18n';

export function SystemOverview({ system, online }: { system: HostSystem; online: boolean }) {
  const cell = (label: string, value: React.ReactNode, sub?: string) => (
    <div className="min-w-0">
      <p className="text-[0.72rem] text-ink-2">{label}</p>
      <p className="truncate text-[0.86rem] text-white" title={typeof value === 'string' ? value : undefined}>
        {value}
      </p>
      {sub && <p className="truncate text-[0.72rem] text-ink-2">{sub}</p>}
    </div>
  );
  return (
    <Card icon={Info} title={t('System Overview')}>
      <div className="flex flex-1 items-center gap-[1.2rem] pb-[0.3rem]">
        <div className="flex w-[14.4rem] shrink-0 flex-nowrap items-center gap-[0.9rem] border-r border-line pr-[0.8rem] max-lg:w-full max-lg:border-r-0 max-lg:border-b max-lg:pr-0 max-lg:pb-[0.8rem]">
          <span className="shrink-0" title={system.platform}>
            <OsLogo family={system.osFamily} size="3.3rem" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.72rem] text-ink-2">{t('Operating System')}</p>
            <p className="truncate text-[0.96rem] font-semibold text-white" title={system.osName}>
              {system.osName}
            </p>
            <p className="truncate text-[0.72rem] text-ink-2" title={system.kernel}>
              {t('Linux {kernel}', { kernel: system.kernel })}
            </p>
          </div>
        </div>
        <div className="grid flex-1 grid-cols-2 gap-x-[1rem] gap-y-[0.7rem] max-lg:basis-full lg:grid-cols-[1fr_1fr_1.1fr]">
          {cell(t('Hostname'), system.hostname)}
          <div className="lg:col-span-2">{cell(t('Uptime'), uptimeLong(system.uptimeSeconds))}</div>
          {cell(t('Architecture'), system.arch)}
          {cell(t('Kernel Version'), system.kernel)}
          {cell(
            t('Server Status'),
            <span className={`flex flex-nowrap items-center gap-[0.4rem] ${online ? 'text-green' : 'text-red'}`}>
              <Dot tone={online ? 'green' : 'red'} /> {online ? t('Online') : t('Offline')}
            </span>,
          )}
        </div>
      </div>
    </Card>
  );
}
