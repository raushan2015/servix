// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshIpRule } from '@servix/types';
import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t as tr } from '@/lib/i18n';

export type IpList = 'allowed' | 'blocked';

/** Allowed / Blocked IP Addresses for SSH (and addresses Fail2ban has banned). */
export function IpRulesCard({ allowed, blocked, banned, canManage, onAdd, onRemove, onUnban }: { allowed: SshIpRule[]; blocked: SshIpRule[]; banned: string[]; canManage: boolean; onAdd: (list: IpList) => void; onRemove: (list: IpList, r: SshIpRule) => void; onUnban: (ip: string) => void }) {
  const [tab, setTab] = useState<IpList>('allowed');
  const rows: { address: string; description: string; banned?: boolean }[] = tab === 'allowed' ? allowed : [...blocked, ...banned.map((ip) => ({ address: ip, description: tr('Banned by Fail2ban'), banned: true }))];
  return (
    <Panel
      icon={ShieldCheck}
      title={tr('Allowed / Blocked IP Addresses')}
      subtitle={tr('Control which IP addresses can access SSH.')}
      tight
      className="lg:col-start-1 lg:row-span-2 lg:row-start-2"
      actions={
        <Btn variant="primary" disabled={!canManage} onClick={() => onAdd(tab)} icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}>
          {tr('Add IP')}
        </Btn>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col px-[0.45rem] pt-[0.3rem] pb-[0.35rem]">
        <div role="tablist" className="grid h-[1.45rem] w-[18.7rem] max-lg:max-w-full shrink-0 grid-cols-2 gap-[0.2rem]">
          {(['allowed', 'blocked'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-t-[0.3rem] text-[0.7rem] ${tab === t ? 'bg-brand-deep text-white' : 'text-ink hover:text-white'}`}>
              {t === 'allowed' ? tr('Allowed IPs{v1}', { v1: allowed.length ? ` (${allowed.length})` : '' }) : tr('Blocked IPs{v1}', { v1: blocked.length + banned.length ? ` (${blocked.length + banned.length})` : '' })}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-line">
          <table className="w-full table-fixed text-left text-[0.68rem]">
            <colgroup>
              <col className="w-[12.3rem] max-lg:max-w-full" />
              <col />
              <col className="w-[3.5rem]" />
            </colgroup>
            <thead className="text-ink-2">
              <tr className="h-[1.2rem]">
                <th className="pl-[0.4rem] font-normal">{tr('IP Address / Range')}</th>
                <th className="font-normal">{tr('Description')}</th>
                <th className="pr-[0.4rem] text-right font-normal">{tr('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.address} className="h-[1.15rem] text-ink">
                  <td className="truncate pl-[0.4rem] text-white">{r.address}</td>
                  <td className="truncate">{r.description || '—'}</td>
                  <td className="pr-[0.4rem] text-right">
                    <button type="button" aria-label={`${r.banned ? 'Unban' : 'Remove'} ${r.address}`} disabled={!canManage} onClick={() => (r.banned ? onUnban(r.address) : onRemove(tab, r))} className="text-red hover:text-[#ff8a9a] disabled:opacity-40">
                      <Trash2 className="h-[0.75rem] w-[0.75rem]" />
                    </button>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={3} className="py-[0.3rem] pl-[0.4rem] text-muted">
                    {tab === 'allowed' ? tr('Any address may connect.') : tr('Nothing blocked.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Panel>
  );
}
