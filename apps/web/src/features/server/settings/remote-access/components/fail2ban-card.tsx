// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Fail2banStatus } from '@servix/types';
import { Download, FileSearch, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { SettingRow } from './setting-row';
import { t } from '@/lib/i18n';

const input = 'h-[1.5rem] w-[8.2rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.5rem] text-[0.72rem] text-white disabled:opacity-50';

/** Fail2ban Protection for SSH: on/off, limits, status. Mount with a key per loaded state. */
export function Fail2banCard({ f, canManage, busy, onSave, onInstall, onStatus }: { f: Fail2banStatus | undefined; canManage: boolean; busy: boolean; onSave: (v: { enabled?: boolean; maxRetry?: number; banTime?: number; findTime?: number }) => void; onInstall: () => void; onStatus: () => void }) {
  const [v, setV] = useState({ maxRetry: String(f?.maxRetry ?? 5), banTime: String(f?.banTime ?? 60), findTime: String(f?.findTime ?? 10) });
  const locked = !canManage || busy || !f?.installed;
  const nums = { maxRetry: Number(v.maxRetry), banTime: Number(v.banTime), findTime: Number(v.findTime) };
  const valid = nums.maxRetry >= 1 && nums.maxRetry <= 100 && nums.banTime >= 1 && nums.findTime >= 1;
  const dirty = !!f && (nums.maxRetry !== f.maxRetry || nums.banTime !== f.banTime || nums.findTime !== f.findTime);
  const field = (k: keyof typeof v, label: string) => (
    <SettingRow dense label={label}>
      <input aria-label={label} className={input} value={v[k]} disabled={locked} onChange={(e) => setV({ ...v, [k]: e.target.value.replace(/\D/g, '') })} />
    </SettingRow>
  );
  return (
    <Panel icon={ShieldCheck} title={t('Fail2ban Protection')} subtitle={t('Protect against brute-force SSH attacks.')} tight className="lg:col-start-3 lg:row-span-2 lg:row-start-1">
      {f && !f.installed ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-[0.6rem] px-[0.8rem]">
          <p className="text-[0.76rem] text-ink">{t('Fail2ban is not installed.')}</p>
          <Btn variant="primary" size="md" disabled={!canManage || !f.packageManager} onClick={onInstall} icon={<Download className="h-[0.9rem] w-[0.9rem]" />}>
            {t('Install Fail2ban')}
          </Btn>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-[0.05rem] px-[0.7rem] pt-[0.2rem] pb-[0.45rem]">
          <SettingRow dense label={f && !f.running ? t('Enabled (service stopped)') : t('Enabled')}>
            <Toggle label={t('Fail2ban SSH protection')} checked={!!f?.jailEnabled && !!f.running} disabled={locked || !valid} onChange={(on) => onSave({ enabled: on, ...nums })} />
          </SettingRow>
          {field('maxRetry', t('Max Retry Attempts'))}
          {field('banTime', t('Ban Time (minutes)'))}
          {field('findTime', t('Find Time (minutes)'))}
          <div className="mt-auto flex gap-[0.4rem]">
            {dirty && f?.jailEnabled && (
              <Btn variant="primary" disabled={locked || !valid} onClick={() => onSave(nums)}>
                {t('Save')}
              </Btn>
            )}
            <Btn className="flex-1" disabled={!f?.running} onClick={onStatus} icon={<FileSearch className="h-[0.9rem] w-[0.9rem]" />}>
              {t('View Fail2ban Status')}
            </Btn>
          </div>
        </div>
      )}
    </Panel>
  );
}
