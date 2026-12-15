// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshConnectionInfo } from '@servix/types';
import { Info, Wifi } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { CopyField } from './copy-field';
import { t } from '@/lib/i18n';

/** How to connect: host name, address, port and ready-to-paste ssh commands (from the server's own data). */
export function ConnectionInfoCard({ c, testing, onTest }: { c: SshConnectionInfo | undefined; testing: boolean; onTest: () => void }) {
  const host = c?.ip ?? c?.fqdn ?? '';
  const who = c?.user ? `${c.user}@` : '';
  const cmd = c ? `ssh ${c.port !== 22 ? `-p ${c.port} ` : ''}${who}${host}` : '';
  return (
    <Panel icon={Info} title={t('Connection Information')} subtitle={t('Use the information below to connect to this server.')} tight className="relative z-[2] lg:col-start-3 lg:row-span-2 lg:row-start-1">
      <div className="flex flex-1 flex-col gap-[0.3rem] px-[0.7rem] pt-[0.35rem] pb-[0.55rem]">
        {(
          [
            ['Hostname', c?.fqdn ?? '—'],
            ['IP Address', c?.ip ?? '—'],
            ['SSH Port', c ? String(c.port) : '—'],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[5.4rem_minmax(0,1fr)] items-center text-[0.74rem] text-ink">
            {k}
            <CopyField value={v} label={k} />
          </div>
        ))}
        <div className="mt-[0.15rem] rounded-[0.35rem] border border-line px-[0.45rem] py-[0.3rem]">
          <p className="mb-[0.2rem] text-[0.68rem] text-ink">{t('SSH Command (Linux / macOS)')}</p>
          <CopyField value={cmd} mono label={t('SSH command')} />
        </div>
        <div className="rounded-[0.35rem] border border-line px-[0.45rem] py-[0.3rem]">
          <p className="mb-[0.2rem] text-[0.68rem] text-ink">{t('SSH Command (Windows - PowerShell)')}</p>
          <CopyField value={cmd} mono label={t('PowerShell SSH command')} />
        </div>
        <Btn size="md" disabled={!c || testing} onClick={onTest} className="mt-auto w-full border-brand/60" icon={<Wifi className="h-[0.95rem] w-[0.95rem]" />}>
          {testing ? t('Testing…') : t('Test Connection')}
        </Btn>
      </div>
    </Panel>
  );
}
