// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FirewallRule, FirewallStatus } from '@servix/types';
import { Download, FileText, Plus, RefreshCw, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { StatusDot } from '../../components/status-dot';
import { Panel } from '../../components/panel';
import { t as tr } from '@/lib/i18n';

type Tab = 'all' | 'in' | 'out' | 'custom';
const TONE: Record<FirewallRule['action'], string> = { allow: 'text-green', limit: 'text-amber', deny: 'text-red', reject: 'text-red' };

/** Firewall (UFW / firewalld): on/off, rules by direction, add/reset/reload. Read-only nftables/iptables get the raw view. */
export function FirewallCard({ f, canManage, busy, onToggle, onAdd, onDelete, onReset, onReload, onInstall, onRaw }: { f: FirewallStatus | undefined; canManage: boolean; busy: boolean; onToggle: (on: boolean) => void; onAdd: () => void; onDelete: (r: FirewallRule) => void; onReset: () => void; onReload: () => void; onInstall: () => void; onRaw: () => void }) {
  const [tab, setTab] = useState<Tab>('all');
  const rules = f?.rules ?? [];
  const rows = rules.filter((r) => (tab === 'all' ? true : tab === 'custom' ? !!r.source : r.direction === tab));
  const title = f?.backend === 'ufw' ? 'Firewall (UFW)' : f?.backend === 'firewalld' ? 'Firewall (firewalld)' : f?.backend ? `Firewall (${f.backend})` : 'Firewall';
  const locked = !canManage || busy || !f?.manageable;
  return (
    <Panel
      icon={ShieldCheck}
      title={title}
      subtitle={tr('Manage firewall rules to control incoming and outgoing traffic.')}
      tight
      actions={
        f && (
          <>
            <StatusDot tone={f.active ? 'green' : 'gray'}>{f.active ? tr('Active') : tr('Inactive')}</StatusDot>
            {f.manageable && <Toggle label={tr('Firewall on')} checked={f.active} disabled={locked} onChange={onToggle} />}
            {f.manageable ? (
              <>
                <Btn variant="primary" disabled={locked} onClick={onAdd} icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}>
                  {tr('Add Rule')}
                </Btn>
                <Btn disabled={locked || f.backend !== 'ufw'} onClick={onReset} icon={<RotateCcw className="h-[0.85rem] w-[0.85rem]" />}>
                  {tr('Reset')}
                </Btn>
                <Btn disabled={!canManage || busy || !f.active} onClick={onReload} icon={<RefreshCw className="h-[0.85rem] w-[0.85rem]" />}>
                  {tr('Reload')}
                </Btn>
              </>
            ) : (
              <>
                {f.raw && (
                  <Btn onClick={onRaw} icon={<FileText className="h-[0.85rem] w-[0.85rem]" />}>
                    {tr('View rules')}
                  </Btn>
                )}
                <Btn variant="primary" disabled={!canManage || !f.packageManager} onClick={onInstall} icon={<Download className="h-[0.85rem] w-[0.85rem]" />}>
                  {tr('Install firewall')}
                </Btn>
              </>
            )}
          </>
        )
      }
    >
      <div className="flex min-h-0 flex-1 flex-col px-[0.55rem] pt-[0.5rem] pb-[0.5rem]">
        <div role="tablist" className="flex shrink-0 gap-[0.3rem]">
          {(
            [
              ['all', 'All Rules', rules.length],
              ['in', 'Inbound', rules.filter((r) => r.direction === 'in').length],
              ['out', 'Outbound', rules.filter((r) => r.direction === 'out').length],
              ['custom', 'Custom', rules.filter((r) => !!r.source).length],
            ] as [Tab, string, number][]
          ).map(([t, label, n]) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`h-[1.85rem] min-w-[5.4rem] rounded-[0.3rem] border px-[0.6rem] text-[0.72rem] ${tab === t ? 'border-brand-deep bg-brand-deep text-white' : 'border-line text-ink hover:text-white'}`}>
              {label}
              {t !== 'all' && t !== 'custom' ? ` (${n})` : ''}
            </button>
          ))}
          {f?.dockerBypass && <span className="ml-auto self-center truncate text-[0.66rem] text-amber" title={tr('Docker publishes container ports with its own iptables rules, which are checked before these')}>{tr('Docker-published ports bypass these rules')}</span>}
        </div>
        {f && !f.manageable ? (
          <p className="mt-[0.8rem] text-[0.76rem] text-ink">{f.backend ? tr('This server filters with {backend} rules written by other tools (Docker, libvirt or by hand) — view them above. Install {v2} to manage rules here.', { backend: f.backend, v2: f.packageManager === 'dnf' || f.packageManager === 'yum' ? 'firewalld' : 'ufw' }) : tr('No firewall tools were found on this server.')}</p>
        ) : (
          <div className="mt-[0.45rem] min-h-0 flex-1 overflow-y-auto rounded-[0.35rem] border border-line">
            <table className="w-full table-fixed text-left text-[0.72rem]">
              <colgroup>
                <col className="w-[2.6rem]" />
                <col className="w-[4.2rem]" />
                <col className="w-[4.8rem]" />
                <col className="w-[4.4rem]" />
                <col className="w-[6.7rem]" />
                <col className="w-[7.5rem]" />
                <col />
                <col className="w-[3.4rem]" />
              </colgroup>
              <thead className="sticky top-0 z-[1] bg-[#0a1e3d] text-ink-2">
                <tr className="h-[1.75rem]">
                  <th className="pl-[0.6rem] font-normal">{tr('ID')}</th>
                  <th className="font-normal">{tr('Action')}</th>
                  <th className="font-normal">{tr('Direction')}</th>
                  <th className="font-normal">{tr('Protocol')}</th>
                  <th className="font-normal">{tr('Port / Service')}</th>
                  <th className="font-normal">{tr('Source')}</th>
                  <th className="font-normal">{tr('Description')}</th>
                  <th className="pr-[0.5rem] text-right font-normal">{tr('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="h-[1.55rem] border-t border-line text-ink">
                    <td className="pl-[0.6rem]">{rules.indexOf(r) + 1}</td>
                    <td className={`capitalize ${TONE[r.action]}`}>{r.action}</td>
                    <td>{r.direction === 'in' ? tr('In') : tr('Out')}</td>
                    <td className="uppercase">{r.protocol === 'any' ? tr('Any') : r.protocol}</td>
                    <td className="truncate">{r.port ? `${r.port}${r.service ? ` (${r.service})` : ''}` : tr('Any')}</td>
                    <td className="truncate">{r.source ?? tr('Any')}</td>
                    <td className="truncate" title={r.description}>
                      {r.description || '—'}
                    </td>
                    <td className="pr-[0.5rem] text-right">
                      <button type="button" aria-label={tr('Delete rule {v1}', { v1: rules.indexOf(r) + 1 })} disabled={locked} onClick={() => onDelete(r)} className="inline-flex h-[1.3rem] w-[1.7rem] items-center justify-center rounded-[0.25rem] border border-red/60 bg-[#5a1422] text-[#ff8a9a] hover:bg-[#7a1a2e] disabled:opacity-40">
                        <Trash2 className="h-[0.75rem] w-[0.75rem]" />
                      </button>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={8} className="py-[1rem] text-center text-muted">
                      {f ? tr('No {v1}rules. Default: incoming {v2}, outgoing {v3}.', { v1: tab === 'all' ? '' : tab === 'custom' ? 'source-specific ' : `${tab === 'in' ? 'inbound' : 'outbound'} `, v2: f.defaultIncoming ?? '?', v3: f.defaultOutgoing ?? '?' }) : tr('Loading…')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Panel>
  );
}
