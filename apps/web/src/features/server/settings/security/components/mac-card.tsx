// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MacProfile, MacStatus } from '@servix/types';
import { Eye, MoreHorizontal, ShieldHalf } from 'lucide-react';
import { useState } from 'react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { Btn } from '../../components/btn';
import { StatusDot } from '../../components/status-dot';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

type Tab = 'enforce' | 'complain' | 'all';

/** AppArmor profiles (or SELinux mode): whichever mandatory access control the kernel runs. */
export function MacCard({ m, canManage, busy, onMode, onSelinux, onAll }: { m: MacStatus | undefined; canManage: boolean; busy: boolean; onMode: (p: MacProfile, mode: 'enforce' | 'complain' | 'disabled') => void; onSelinux: (mode: 'enforcing' | 'permissive') => void; onAll: () => void }) {
  const [tab, setTab] = useState<Tab>('enforce');
  const name = m?.kind === 'selinux' ? 'SELinux' : 'AppArmor';
  const profiles = m?.profiles ?? [];
  const rows = profiles.filter((p) => (tab === 'all' ? true : tab === 'enforce' ? p.mode === 'enforce' : p.mode !== 'enforce'));
  const enforcing = m?.kind === 'selinux' ? m.mode === 'enforcing' : profiles.some((p) => p.mode === 'enforce');
  return (
    <Panel icon={ShieldHalf} title={name} subtitle={m?.kind === 'selinux' ? t('Mandatory access control policy for every process.') : t('Application security profiles to restrict program capabilities.')} tight actions={m?.kind && <StatusDot tone={enforcing ? 'green' : 'amber'}>{enforcing ? t('Enforcing') : m.kind === 'selinux' ? (m.mode ?? '').replace(/^./, (c) => c.toUpperCase()) : t('Complain')}</StatusDot>}>
      {!m?.kind ? (
        <p className="px-[0.8rem] py-[1rem] text-[0.76rem] text-ink">{m ? t('This kernel runs neither AppArmor nor SELinux, so programs are not confined by a security policy. Some NAS, appliance and container-host kernels are built without either.') : t('Loading…')}</p>
      ) : m.kind === 'selinux' ? (
        <div className="flex flex-1 flex-col gap-[0.6rem] px-[0.8rem] pt-[0.6rem] text-[0.78rem] text-ink">
          <p>
            {t('Mode')} <span className="text-white">{m.mode}</span> {t('· policy')} <span className="text-white">{m.policy ?? '—'}</span>
          </p>
          <div className="flex gap-[0.5rem]">
            <Btn variant={m.mode === 'enforcing' ? 'primary' : 'outline'} disabled={!canManage || busy || m.mode === 'enforcing'} onClick={() => onSelinux('enforcing')}>
              {t('Enforcing')}
            </Btn>
            <Btn variant={m.mode === 'permissive' ? 'primary' : 'outline'} disabled={!canManage || busy || m.mode === 'permissive'} onClick={() => onSelinux('permissive')}>
              {t('Permissive')}
            </Btn>
          </div>
          <p className="text-[0.72rem] text-ink-2">{t('Permissive logs what would be blocked without blocking it. The mode is kept after a restart.')}</p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-[0.55rem] pt-[0.45rem] pb-[0.5rem]">
          <div role="tablist" className="grid shrink-0 grid-cols-3 gap-[0.3rem]">
            {(
              [
                ['enforce', `Enforcing (${profiles.filter((p) => p.mode === 'enforce').length})`],
                ['complain', `Complain / Off (${profiles.filter((p) => p.mode !== 'enforce').length})`],
                ['all', `All (${profiles.length})`],
              ] as [Tab, string][]
            ).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-[1.8rem] rounded-[0.3rem] border text-[0.72rem] ${tab === k ? 'border-brand-deep bg-brand-deep text-white' : 'border-line text-ink hover:text-white'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="mt-[0.4rem] min-h-0 flex-1 overflow-y-auto">
            <table className="w-full table-fixed text-left text-[0.72rem]">
              <colgroup>
                <col className="w-[9rem]" />
                <col className="w-[4.8rem]" />
                <col className="w-[4.4rem]" />
                <col />
                <col className="w-[3rem]" />
              </colgroup>
              <thead className="text-ink-2">
                <tr className="h-[1.6rem] border-b border-line">
                  <th className="pl-[0.3rem] font-normal">{t('Profile Name')}</th>
                  <th className="font-normal">{t('Status')}</th>
                  <th className="font-normal">{t('Mode')}</th>
                  <th className="font-normal">{t('Confines')}</th>
                  <th className="text-right font-normal">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.name} className="h-[1.55rem] text-ink">
                    <td className="truncate pl-[0.3rem] text-white" title={p.name}>
                      {p.name}
                    </td>
                    <td>
                      <StatusDot tone={p.mode === 'disabled' ? 'gray' : 'green'}>{p.mode === 'disabled' ? t('Off') : t('Loaded')}</StatusDot>
                    </td>
                    <td className="capitalize">{p.mode}</td>
                    <td className="truncate" title={p.file ?? t('Loaded by its application')}>
                      {p.description}
                    </td>
                    <td className="text-right">
                      <MenuButton label={t('Actions for {name}', { name: p.name })} trigger={<MoreHorizontal className="h-[0.8rem] w-[0.8rem]" />} className="inline-flex h-[1.25rem] w-[1.8rem] items-center justify-center rounded-[0.25rem] border border-line-strong bg-[#071d39] text-white">
                        {(close) =>
                          (['enforce', 'complain', 'disabled'] as const).map((mode) => (
                            <button key={mode} type="button" role="menuitem" disabled={!canManage || busy || !m.tools || !p.file || p.mode === mode} title={!m.tools ? t('AppArmor tools are not installed on this server') : !p.file ? t('Loaded by its application') : undefined} className={menuItem} onClick={() => (close(), onMode(p, mode))}>
                              {mode === 'enforce' ? t('Enforce') : mode === 'complain' ? t('Complain (log only)') : t('Disable')}
                            </button>
                          ))
                        }
                      </MenuButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-[0.35rem] flex shrink-0 justify-end">
            <Btn onClick={onAll} icon={<Eye className="h-[0.85rem] w-[0.85rem]" />}>
              {t('View All Profiles')}
            </Btn>
          </div>
        </div>
      )}
    </Panel>
  );
}
