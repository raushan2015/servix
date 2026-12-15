// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DnsSettings } from '@servix/types';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { StatusDot } from '../../components/status-dot';
import { t as tr } from '@/lib/i18n';

export interface DnsInput {
  servers: string[];
  searchDomains: string[];
  options: string[];
}
type Tab = 'servers' | 'search' | 'options';
const ORDER = ['Primary', 'Secondary', 'Tertiary'];

/** DNS Settings: system-wide servers (plus the ones DHCP hands out), search domains and resolver options. */
export function DnsCard({ dns, canManage, busy, onAddServer, onSave }: { dns: DnsSettings | undefined; canManage: boolean; busy: boolean; onAddServer: () => void; onSave: (d: DnsInput, done: string) => void }) {
  const [tab, setTab] = useState<Tab>('servers');
  const [text, setText] = useState('');
  const configured = (dns?.servers ?? []).filter((s) => s.configured).map((s) => s.address);
  const current: DnsInput = { servers: configured, searchDomains: dns?.searchDomains ?? [], options: dns?.options ?? [] };
  const locked = !canManage || !dns || busy;
  const list = tab === 'search' ? current.searchDomains : current.options;
  const add = () => {
    const v = text.trim();
    if (!v) return;
    onSave(tab === 'search' ? { ...current, searchDomains: [...current.searchDomains, v] } : { ...current, options: [...current.options, v] }, tab === 'search' ? `Added search domain ${v}.` : `Added resolver option ${v}.`);
    setText('');
  };
  const optionsReadOnly = dns?.manager === 'systemd-resolved';
  return (
    <Panel
      title={tr('DNS Settings')}
      tight
      actions={
        <Btn variant="primary" disabled={locked} onClick={onAddServer} icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}>
          {tr('Add DNS Server')}
        </Btn>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col px-[0.7rem] pt-[0.5rem] pb-[0.55rem]">
        <div role="tablist" className="grid h-[2rem] w-[21rem] max-lg:max-w-full max-w-full shrink-0 grid-cols-3 gap-[0.3rem]">
          {(
            [
              ['servers', 'DNS Servers'],
              ['search', 'Search Domains'],
              ['options', 'DNS Options'],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-[0.3rem] border text-[0.74rem] ${tab === t ? 'border-brand-deep bg-brand-deep text-white' : 'border-line text-ink hover:text-white'}`}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'servers' ? (
          <div className="mt-[0.5rem] min-h-0 flex-1 overflow-y-auto rounded-[0.35rem] border border-line">
            <table className="w-full table-fixed text-left text-[0.74rem]">
              <colgroup>
                <col className="w-[2rem]" />
                <col />
                <col className="w-[5.2rem]" />
                <col className="w-[5.6rem]" />
                <col className="w-[3.6rem]" />
              </colgroup>
              <thead className="sticky top-0 bg-[#0a1e3d] text-ink-2">
                <tr className="h-[1.85rem]">
                  <th className="pl-[0.6rem] font-normal">#</th>
                  <th className="font-normal">{tr('DNS Server')}</th>
                  <th className="font-normal">{tr('Type')}</th>
                  <th className="font-normal">{tr('Status')}</th>
                  <th className="pr-[0.6rem] text-right font-normal">{tr('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {(dns?.servers ?? []).map((s, i) => (
                  <tr key={`${s.address}-${s.iface ?? ''}`} className="h-[2.05rem] border-t border-line text-ink">
                    <td className="pl-[0.6rem]">{i + 1}</td>
                    <td className="truncate text-white" title={s.address}>
                      {s.address}
                    </td>
                    <td className="truncate" title={s.iface ? tr('Learned from DHCP on {iface}', { iface: s.iface }) : undefined}>
                      {s.configured ? (ORDER[configured.indexOf(s.address)] ?? tr('Extra')) : s.iface ? tr('DHCP · {iface}', { iface: s.iface }) : tr('Resolver')}
                    </td>
                    <td>{s.reachable == null ? <span className="text-muted">—</span> : <StatusDot tone={s.reachable ? 'green' : 'red'}>{s.reachable ? tr('Active') : tr('No answer')}</StatusDot>}</td>
                    <td className="pr-[0.6rem] text-right">
                      {s.configured && (
                        <button
                          type="button"
                          aria-label={tr('Remove {address}', { address: s.address })}
                          disabled={locked}
                          onClick={() => onSave({ ...current, servers: configured.filter((x) => x !== s.address) }, `Removed DNS server ${s.address}.`)}
                          className="inline-flex h-[1.6rem] w-[2rem] items-center justify-center rounded-[0.3rem] border border-red/60 bg-[#5a1422] text-[#ff8a9a] hover:bg-[#7a1a2e] disabled:opacity-40"
                        >
                          <Trash2 className="h-[0.85rem] w-[0.85rem]" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!dns?.servers.length && (
                  <tr>
                    <td colSpan={5} className="py-[1rem] text-center text-muted">
                      {dns ? tr('No DNS servers') : tr('Loading…')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-[0.5rem] flex min-h-0 flex-1 flex-col gap-[0.4rem]">
            {tab === 'options' && optionsReadOnly ? (
              <p className="text-[0.74rem] text-ink">{tr('systemd-resolved writes the resolver options itself')}{list.length ? `: ${list.join(' ')}` : ''}.</p>
            ) : (
              <>
                <div className="flex min-h-0 flex-1 flex-wrap content-start gap-[0.4rem] overflow-y-auto">
                  {list.map((v) => (
                    <span key={v} className="inline-flex h-[1.6rem] items-center gap-[0.4rem] rounded-[0.3rem] border border-line-strong bg-white/5 px-[0.5rem] text-[0.74rem] text-white">
                      {v}
                      <button type="button" aria-label={tr('Remove {v}', { v })} disabled={locked} className="text-ink-2 hover:text-red disabled:opacity-40" onClick={() => onSave(tab === 'search' ? { ...current, searchDomains: list.filter((x) => x !== v) } : { ...current, options: list.filter((x) => x !== v) }, `Removed ${v}.`)}>
                        <Trash2 className="h-[0.75rem] w-[0.75rem]" />
                      </button>
                    </span>
                  ))}
                  {!list.length && <p className="text-[0.74rem] text-muted">{tab === 'search' ? tr('No search domains.') : tr('No resolver options (defaults apply).')}</p>}
                </div>
                <form
                  className="flex gap-[0.4rem]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    add();
                  }}
                >
                  <input value={text} onChange={(e) => setText(e.target.value)} disabled={locked} placeholder={tab === 'search' ? 'home.lan' : tr('edns0, ndots:2, rotate')} className="h-[1.85rem] min-w-0 flex-1 rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.5rem] text-[0.74rem] text-white placeholder:text-subtle" />
                  <Btn type="submit" disabled={locked || !text.trim()}>
                    {tr('Add')}
                  </Btn>
                </form>
              </>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
