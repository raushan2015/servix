// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { InitSystem } from '@servix/types';
import { SquareTerminal } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

/** Service Commands: one allow-listed systemctl (or init script) command for the selected service. */
export function ServiceCommandsCard({ name, init, canManage, busy, onRun }: { name: string | null; init: InitSystem | null; canManage: boolean; busy: boolean; onRun: (command: string) => void }) {
  const [cmd, setCmd] = useState('');
  const tool = init === 'systemd' ? 'systemctl' : init === 'openrc' ? 'rc-service' : 'service script';
  const go = () => cmd.trim() && onRun(cmd.trim());
  return (
    <Panel icon={SquareTerminal} title={t('Service Commands')} subtitle={t('Execute {tool} commands for {v2}.', { tool, v2: name ?? 'the selected service' })} tight>
      <form className="flex items-center gap-[0.55rem] px-[0.7rem] pt-[0.45rem] pb-[0.5rem]" onSubmit={(e) => (e.preventDefault(), go())}>
        <input aria-label={t('Service command')} value={cmd} onChange={(e) => setCmd(e.target.value)} disabled={!name} placeholder={t('Enter {tool} command (e.g. status, reload, restart)', { tool })} className="h-[2.1rem] min-w-0 flex-1 rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.6rem] text-[0.74rem] text-white outline-none placeholder:text-subtle focus:border-brand" />
        <Btn type="submit" size="md" variant="primary" className="w-[4.1rem]" disabled={!canManage || busy || !name || !cmd.trim()}>
          {busy ? '…' : t('Run')}
        </Btn>
      </form>
    </Panel>
  );
}
