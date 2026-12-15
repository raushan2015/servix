// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostOverview, ServerSummary } from '@servix/types';
import { Server } from 'lucide-react';
import { ServerPicker } from './server-picker';
import { t } from '@/lib/i18n';

/** Title, server picker, online state and "Last updated". */
export function ServerHeader({ overview, servers, error }: { overview?: HostOverview; servers?: ServerSummary[]; error?: string }) {
  const online = !!overview && !error;
  const at = overview ? new Date(overview.collectedAt) : null;

  return (
    <div className="flex items-center gap-[1rem] max-lg:flex-wrap max-lg:gap-[0.6rem]">
      <span className="flex h-[3.1rem] w-[2.8rem] shrink-0 items-center justify-center rounded-[0.45rem] bg-gradient-to-b from-[#1e7bff] to-[#0b4fd1] text-white shadow-[0_0_1rem_rgba(30,123,255,0.4)]">
        <Server className="h-[1.7rem] w-[1.7rem]" />
      </span>
      <div className="min-w-0 max-lg:flex-1">
        <h1 className="text-[1.5rem] leading-[1.9rem] font-bold text-white lg:text-[1.95rem] lg:leading-[2.2rem]">{t('My Server')}</h1>
        <p className="text-[0.84rem] text-ink-2">{t('Monitor your server hardware, operating system, network and system resources.')}</p>
      </div>

      <ServerPicker servers={servers} className="max-lg:w-full max-lg:[&>button]:w-full lg:ml-auto" />

      <span className={`flex h-[3rem] items-center gap-[0.55rem] rounded-card border px-[1rem] text-[1.05rem] font-medium ${online ? 'border-green/30 bg-green/10 text-green' : 'border-red/30 bg-red/10 text-red'}`}>
        <span className={`h-[0.8rem] w-[0.8rem] rounded-full ${online ? 'bg-green shadow-[0_0_0.5rem_#17e67f]' : 'bg-red'}`} /> {online ? t('Online') : t('Offline')}
      </span>
      <p className="text-[0.86rem] text-ink-2 max-lg:min-w-0 max-lg:flex-1 lg:w-[15rem]">
        {t('Last updated:')}{' '}
        <span className="text-ink">
          {at ? `${at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}  ${at.toLocaleTimeString('en-GB')}` : '—'}
        </span>
      </p>
    </div>
  );
}
