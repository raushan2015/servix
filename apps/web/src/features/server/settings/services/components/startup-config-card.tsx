// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostService, InitSystem } from '@servix/types';
import { Settings2 } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

type Mode = 'enabled' | 'disabled' | 'masked';
const current = (s: HostService | null): Mode | '' => (!s ? '' : s.startup === 'enabled' || s.startup === 'disabled' || s.startup === 'masked' ? s.startup : '');

/** Startup Configuration: start at boot, manual, or masked (systemd). */
export function StartupConfigCard({ s, init, canManage, busy, onApply }: { s: HostService | null; init: InitSystem | null; canManage: boolean; busy: boolean; onApply: (m: Mode) => void }) {
  const [picked, setPicked] = useState<Mode | ''>(current(s));
  const fixed = s?.startup === 'static' || s?.startup === 'generated' || s?.startup === 'indirect';
  return (
    <Panel icon={Settings2} title={t('Startup Configuration')} subtitle={t('Configure when this service starts.')} tight>
      <div className="flex items-center gap-[0.6rem] px-[0.7rem] pt-[0.45rem] pb-[0.5rem]">
        <span className="shrink-0 text-[0.76rem] text-ink">{t('Startup Type')}</span>
        <select aria-label={t('Startup type')} value={picked} disabled={!s || fixed} onChange={(e) => setPicked(e.target.value as Mode)} className="h-[2.1rem] min-w-0 flex-1 rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.55rem] text-[0.76rem] text-white disabled:opacity-60">
          {(!s || fixed) && <option value="">{fixed ? t('{v1}{v2} (set by other units)', { v1: s!.startup[0]!.toUpperCase(), v2: s!.startup.slice(1) }) : '—'}</option>}
          <option value="enabled">{t('Enabled (start at boot)')}</option>
          <option value="disabled">{t('Disabled (manual start)')}</option>
          {init === 'systemd' && <option value="masked">{t('Masked (never start)')}</option>}
        </select>
        <Btn size="md" variant="primary" className="w-[4.1rem]" disabled={!canManage || busy || !s || !picked || picked === current(s) || (picked !== 'enabled' && s.protected)} title={s?.protected && picked !== 'enabled' ? t('Keeps the server or Servix running') : undefined} onClick={() => picked && onApply(picked)}>
          {t('Apply')}
        </Btn>
      </div>
    </Panel>
  );
}
