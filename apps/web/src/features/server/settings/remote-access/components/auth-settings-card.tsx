// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { PermitRootLogin, SshConfig } from '@servix/types';
import { Lock, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { SettingRow } from './setting-row';
import { t, tk } from '@/lib/i18n';

export type AuthDraft = Pick<SshConfig, 'passwordAuthentication' | 'pubkeyAuthentication' | 'permitRootLogin' | 'permitEmptyPasswords' | 'challengeResponse'> & { usePam: boolean | null };
const ROOT: [PermitRootLogin, string][] = [
  ['prohibit-password', tk('Keys only (recommended)')],
  ['no', tk('Prohibit')],
  ['yes', tk('Allow (password too)')],
  ['forced-commands-only', tk('Forced commands only')],
];

/** Authentication Settings: how people may log in. Mount with a key per loaded config. */
export function AuthSettingsCard({ c, canManage, busy, onApply }: { c: SshConfig | null | undefined; canManage: boolean; busy: boolean; onApply: (changed: Partial<AuthDraft>) => void }) {
  const initial: AuthDraft | null = c ? { passwordAuthentication: c.passwordAuthentication, pubkeyAuthentication: c.pubkeyAuthentication, permitRootLogin: c.permitRootLogin, permitEmptyPasswords: c.permitEmptyPasswords, challengeResponse: c.challengeResponse, usePam: c.usePam } : null;
  const [d, setD] = useState<AuthDraft | null>(initial);
  const locked = !canManage || busy || !d;
  const changed = d && initial ? (Object.fromEntries(Object.entries(d).filter(([k, v]) => initial[k as keyof AuthDraft] !== v)) as Partial<AuthDraft>) : {};
  const none = d && !d.passwordAuthentication && !d.pubkeyAuthentication && !d.challengeResponse;
  const set = (k: keyof AuthDraft) => (v: boolean) => d && setD({ ...d, [k]: v });
  return (
    <Panel icon={Lock} title={t('Authentication Settings')} subtitle={t('Manage SSH authentication methods and security policies.')} tight className="lg:col-start-2 lg:row-start-1">
      <div className="flex flex-1 flex-col px-[0.8rem] pt-[0.3rem] pb-[0.5rem]">
        <SettingRow label={t('Password Authentication')}>
          <Toggle label={t('Password authentication')} checked={!!d?.passwordAuthentication} disabled={locked} onChange={set('passwordAuthentication')} />
        </SettingRow>
        <SettingRow label={t('Public Key Authentication')}>
          <Toggle label={t('Public key authentication')} checked={!!d?.pubkeyAuthentication} disabled={locked} onChange={set('pubkeyAuthentication')} />
        </SettingRow>
        <SettingRow label={t('Permit Root Login')}>
          <select aria-label={t('Permit root login')} disabled={locked} value={d?.permitRootLogin ?? 'prohibit-password'} onChange={(e) => d && setD({ ...d, permitRootLogin: e.target.value as PermitRootLogin })} className="h-[1.75rem] w-[10.3rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.4rem] text-[0.7rem] text-white disabled:opacity-50">
            {ROOT.map(([v, l]) => (
              <option key={v} value={v}>
                {t(l)}
              </option>
            ))}
          </select>
        </SettingRow>
        <SettingRow label={t('Allow Empty Passwords')}>
          <Toggle label={t('Allow empty passwords')} checked={!!d?.permitEmptyPasswords} disabled={locked} onChange={set('permitEmptyPasswords')} />
        </SettingRow>
        <SettingRow label={t('Challenge Response Authentication')}>
          <Toggle label={t('Challenge response authentication')} checked={!!d?.challengeResponse} disabled={locked} onChange={set('challengeResponse')} />
        </SettingRow>
        <div className="flex min-h-[2.05rem] items-center gap-[0.6rem] text-[0.76rem]">
          <span className="text-ink">{t('Use PAM')}</span>
          {d?.usePam == null ? <span className="text-[0.68rem] text-ink-2">n/a</span> : <Toggle label={t('Use PAM')} checked={d.usePam} disabled={locked} onChange={set('usePam')} />}
          <span className="flex-1" />
          {none && <span className="truncate text-[0.66rem] text-red">{t('Keep one login method')}</span>}
          <Btn size="md" variant="primary" disabled={locked || !Object.keys(changed).length || !!none} onClick={() => onApply(changed)} icon={<Wand2 className="h-[0.9rem] w-[0.9rem]" />}>
            {busy ? t('Applying…') : t('Apply Changes')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
