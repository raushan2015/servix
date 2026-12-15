// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Database, CheckCircle2, MinusCircle } from 'lucide-react';
import { useState } from 'react';
import type { RaidConfig } from '@servix/types';
import { Panel } from '@/features/server/settings/components/panel';
import { Btn } from '@/features/server/settings/components/btn';
import { RaidManageDialog } from './raid-manage-dialog';
import { t } from '@/lib/i18n';

const ROLE_COLORS: Record<string, string> = {
  'Parity 1': 'bg-fuchsia-500/20 text-fuchsia-400 border border-fuchsia-500/30',
  'Parity 2': 'bg-pink-500/20 text-pink-400 border border-pink-500/30',
  'Data': 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
  'Spare': 'bg-blue-500/20 text-blue-400 border border-blue-500/30',
  'Failed': 'bg-red-500/20 text-red-400 border border-red-500/30',
  'None': 'bg-white/5 text-ink-2 border border-line',
};

export function RaidConfiguration({ config }: { config: RaidConfig }) {
  const [details, setDetails] = useState(false);
  const none = config.status === 'None';

  return (
    <Panel
      icon={Database}
      title={t('RAID Configuration')}
      actions={<Btn onClick={() => setDetails(true)}>{t('Manage RAID')}</Btn>}
      bodyClassName="px-[0.9rem] pb-[0.9rem]"
      className="flex-1 h-full min-h-0"
    >
      {details && <RaidManageDialog onClose={() => setDetails(false)} />}
      <div className="mb-[0.8rem] flex items-center gap-[0.5rem] text-[0.8rem] border border-line bg-ink/10 rounded px-[0.8rem] py-[0.6rem]">
        {none ? (
          <>
            <MinusCircle className="h-[1.2rem] w-[1.2rem] text-ink-2" />
            <span className="font-medium text-white mr-[0.5rem]">{t('No RAID array')}</span>
            <span className="text-ink-2">
              {config.diskCount} {config.diskCount === 1 ? 'drive' : 'drives'}{t(', none mirrored — a failed drive loses what is not backed up elsewhere')}
            </span>
          </>
        ) : (
          <>
            <CheckCircle2 className={`h-[1.2rem] w-[1.2rem] ${config.status === 'Healthy' ? 'text-green-500' : 'text-amber-500'}`} />
            <span className="font-medium text-white mr-[0.5rem]">{t('RAID Array')} <span className={config.status === 'Healthy' ? 'text-green-500' : 'text-amber-500'}>{config.status}</span></span>
            <span className="text-ink-2">
              {config.type} <span className="mx-[0.4rem]">|</span> {config.diskCount} {t('disks')} <span className="mx-[0.4rem]">|</span> {config.parityCount} {t('parity')} <span className="mx-[0.4rem]">|</span> {config.usableCapacity} {t('usable')}
            </span>
          </>
        )}
      </div>

      <div className="overflow-auto min-h-0 flex-1">
        <table className="w-full text-left text-[0.75rem]">
          <thead>
            <tr className="border-b border-white/5 text-ink-2">
              <th className="py-[0.5rem] font-medium w-[2rem]">#</th>
              <th className="py-[0.5rem] font-medium w-[6rem]">{t('Device')}</th>
              <th className="py-[0.5rem] font-medium">{t('Model')}</th>
              <th className="py-[0.5rem] font-medium w-[5rem]">{t('Size')}</th>
              <th className="py-[0.5rem] font-medium w-[6rem]">{t('Status')}</th>
              <th className="py-[0.5rem] font-medium w-[6rem]">{t('Temperature')}</th>
              <th className="py-[0.5rem] font-medium text-right w-[7rem]">{t('Role')}</th>
            </tr>
          </thead>
          <tbody>
            {config.devices.map((d, i) => (
              <tr key={d.device} className="border-b border-white/5 last:border-0 hover:bg-white/[0.02]">
                <td className="py-[0.5rem] text-ink-2">{i + 1}</td>
                <td className="py-[0.5rem] text-ink-2">{d.device}</td>
                <td className="py-[0.5rem] text-white">{d.model}</td>
                <td className="py-[0.5rem] text-ink-2">{d.size}</td>
                <td className="py-[0.5rem]">
                  <div className="flex items-center gap-[0.3rem]">
                    <div className={`h-[0.4rem] w-[0.4rem] rounded-full ${d.status === 'Online' ? 'bg-green-500' : 'bg-red-500'}`} />
                    <span className={d.status === 'Online' ? 'text-green-500' : 'text-red-500'}>{d.status}</span>
                  </div>
                </td>
                <td className={`py-[0.5rem] ${d.temperature === 'N/A' ? 'text-ink-2' : 'text-green-500'}`}>{d.temperature}</td>
                <td className="py-[0.5rem] text-right">
                  <span className={`rounded-[0.2rem] px-[0.4rem] py-[0.15rem] text-[0.65rem] ${ROLE_COLORS[d.role] || 'bg-white/10 text-white'}`}>
                    {d.role === 'None' ? t('Not in an array') : d.role}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
