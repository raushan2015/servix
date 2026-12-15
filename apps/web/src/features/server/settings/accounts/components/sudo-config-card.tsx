// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SudoSettings } from '@servix/types';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t as tr } from '@/lib/i18n';

const input = 'h-[1.35rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.5rem] text-[0.7rem] text-white placeholder:text-subtle disabled:opacity-50';

/** Sudo Configuration: installed, password prompt, timeout, log file; visudo for the rest. Mount with a key per loaded state. */
export function SudoConfigCard({ s, canManage, busy, onSave, onInstall, onEdit }: { s: SudoSettings | undefined; canManage: boolean; busy: boolean; onSave: (v: { requirePassword?: boolean; timeoutMinutes?: number; logFile?: string | null }) => void; onInstall: () => void; onEdit: () => void }) {
  const [timeout, setTimeoutV] = useState(String(s?.timeoutMinutes ?? 15));
  const [log, setLog] = useState(s?.logFile ?? '');
  const locked = !canManage || busy || !s?.installed;
  const t = Number(timeout);
  const logOk = log === '' || /^\/var\/log\/[A-Za-z0-9_.-]{1,64}$/.test(log);
  const commit = () => {
    if (!s || !logOk || !Number.isInteger(t) || t < 0 || t > 1440) return;
    const v: { timeoutMinutes?: number; logFile?: string | null } = {};
    if (t !== s.timeoutMinutes) v.timeoutMinutes = t;
    if ((log || null) !== s.logFile) v.logFile = log || null;
    if (Object.keys(v).length) onSave(v);
  };
  return (
    <Panel icon={FileText} title={tr('Sudo Configuration')} subtitle={tr('Configure sudo access and privileges.')} tight>
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_11.2rem] gap-x-[1rem] px-[0.8rem] pt-[0.2rem] pb-[0.4rem] text-[0.68rem]">
        <div className="grid grid-cols-[8.6rem_minmax(0,1fr)] items-center gap-y-[0.1rem] text-ink">
          <span>{tr('Enable Sudo')}</span>
          {s?.installed ? (
            <span className="flex items-center" title={s.groups.length ? tr('Groups with sudo: {v1}', { v1: s.groups.join(', ') }) : tr('Installed')}>
              <Toggle label={tr('Sudo installed')} checked disabled onChange={() => undefined} />
            </span>
          ) : (
            <Btn size="xs" variant="primary" disabled={!canManage || !s} onClick={onInstall} icon={<Download className="h-[0.75rem] w-[0.75rem]" />}>
              {tr('Install sudo')}
            </Btn>
          )}
          <span>{tr('Require Password')}</span>
          <Toggle label={tr('Require password for sudo')} checked={s?.requirePassword ?? true} disabled={locked} onChange={(on) => onSave({ requirePassword: on })} />
          <span>{tr('Session Timeout (minutes)')}</span>
          <input aria-label={tr('Sudo session timeout')} className={`${input} w-[4.6rem]`} value={timeout} disabled={locked} onChange={(e) => setTimeoutV(e.target.value.replace(/\D/g, ''))} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
          <span>{tr('Sudo Log File')}</span>
          <input aria-label={tr('Sudo log file')} className={`${input} w-full ${logOk ? '' : 'border-red'}`} value={log} placeholder={tr('System log (default)')} disabled={locked} onChange={(e) => setLog(e.target.value.trim())} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
        </div>
        <div className="flex items-start pt-[0.2rem]">
          <Btn className="w-full" disabled={!canManage} onClick={onEdit} icon={<FileText className="h-[0.85rem] w-[0.85rem]" />}>
            {tr('Edit sudoers (visudo)')}
            <ExternalLink className="ml-auto h-[0.8rem] w-[0.8rem]" />
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
