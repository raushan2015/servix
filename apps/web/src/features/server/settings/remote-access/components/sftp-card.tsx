// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SftpSettings } from '@servix/types';
import { Folder, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { SettingRow } from './setting-row';
import { t } from '@/lib/i18n';

const input = 'h-[1.5rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.5rem] text-[0.72rem] text-white placeholder:text-subtle disabled:opacity-50';

/** SFTP Settings: subsystem on/off and the limits for SFTP-only users. Mount with a key per loaded state. */
export function SftpCard({ s, canManage, busy, onApply }: { s: SftpSettings | undefined; canManage: boolean; busy: boolean; onApply: (v: { enabled: boolean; chrootDirectory: string | null; allowWrite: boolean; maxSessions: number | null }) => void }) {
  const [enabled, setEnabled] = useState(s?.enabled ?? false);
  const [chroot, setChroot] = useState(s?.chrootDirectory ?? '');
  const [write, setWrite] = useState(s?.allowWrite ?? true);
  const [max, setMax] = useState(s?.maxSessions ? String(s.maxSessions) : '');
  const locked = !canManage || busy || !s;
  const chrootOk = chroot === '' || (/^\/[A-Za-z0-9_./%-]+$/.test(chroot) && !chroot.includes('..') && chroot !== '/');
  const maxN = max ? Number(max) : null;
  const dirty = !!s && (enabled !== s.enabled || (chroot || null) !== s.chrootDirectory || write !== s.allowWrite || maxN !== s.maxSessions);
  return (
    <Panel icon={Folder} title={t('SFTP Settings')} subtitle={t('Configure SFTP access and directory restrictions.')} tight className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <div className="flex flex-1 flex-col gap-[0.05rem] px-[0.7rem] pt-[0.2rem] pb-[0.45rem]">
        <SettingRow dense label={t('SFTP Service')}>
          <span className="flex w-[11rem] items-center gap-[0.5rem]">
            <Toggle label={t('SFTP service')} checked={enabled} disabled={locked} onChange={setEnabled} />
            <span className={enabled ? 'text-green' : 'text-ink-2'}>{enabled ? t('Enabled') : t('Disabled')}</span>
          </span>
        </SettingRow>
        <SettingRow dense label={t('Chroot Directory')}>
          <input aria-label={t('Chroot directory')} className={`${input} w-[11rem]`} value={chroot} placeholder={t('/srv/sftp/%u (none)')} disabled={locked} onChange={(e) => setChroot(e.target.value.trim())} title={t('%u is replaced with the user name. SFTP-only users are locked into this folder.')} />
        </SettingRow>
        <SettingRow dense label={t('Allow Write Access')}>
          <span className="w-[11rem]">
            <Toggle label={t('Allow write access')} checked={write} disabled={locked} onChange={setWrite} />
          </span>
        </SettingRow>
        <SettingRow dense label={t('Maximum Sessions')}>
          <input aria-label={t('Maximum sessions')} className={`${input} w-[11rem]`} value={max} placeholder={t('No limit')} disabled={locked} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} />
        </SettingRow>
        <div className="mt-auto flex items-center justify-end gap-[0.5rem]">
          {!chrootOk && <span className="text-[0.66rem] text-red">{t('Absolute path, e.g. /srv/sftp/%u')}</span>}
          <Btn variant="primary" disabled={locked || !dirty || !chrootOk || (maxN != null && (maxN < 1 || maxN > 100))} onClick={() => onApply({ enabled, chrootDirectory: chroot || null, allowWrite: write, maxSessions: maxN })} icon={<Wand2 className="h-[0.85rem] w-[0.85rem]" />}>
            {busy ? t('Applying…') : t('Apply Changes')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
