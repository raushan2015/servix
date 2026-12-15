// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Fail2banOverview } from '@servix/types';
import { Download, FileText, Gavel, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { StatusDot } from '../../components/status-dot';
import { Panel } from '../../components/panel';
import { t as tr } from '@/lib/i18n';

type Tab = 'jails' | 'blocked' | 'settings';
const t = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '—');

/** Fail2ban: jails, current bans and defaults. Mount with a key per loaded state (Settings form). */
export function Fail2banJailsCard({ f, canManage, busy, onJail, onUnban, onDefaults, onAddJail, onEdit, onLogs, onInstall }: { f: Fail2banOverview | undefined; canManage: boolean; busy: boolean; onJail: (jail: string, on: boolean) => void; onUnban: (ip: string) => void; onDefaults: (v: { banTimeMin: number; findTimeMin: number; maxRetry: number; ignoreIp: string[] }) => void; onAddJail: () => void; onEdit: () => void; onLogs: () => void; onInstall: () => void }) {
  const [tab, setTab] = useState<Tab>('jails');
  const d = f?.defaults;
  const [v, setV] = useState({ ban: String(d?.banTimeMin ?? 60), find: String(d?.findTimeMin ?? 10), retry: String(d?.maxRetry ?? 5), ignore: (d?.ignoreIp ?? []).filter((x) => x !== '127.0.0.1/8' && x !== '127.0.0.0/8' && x !== '::1').join(' ') });
  const locked = !canManage || busy || !f?.running;
  const input = 'h-[1.6rem] w-full rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.45rem] text-[0.72rem] text-white disabled:opacity-50';
  return (
    <Panel
      icon={Gavel}
      title={tr('Fail2ban')}
      subtitle={tr('Protect against brute-force attacks.')}
      tight
      actions={f && (f.installed ? <><StatusDot tone={f.running ? 'green' : 'red'}>{f.running ? tr('Active') : tr('Stopped')}</StatusDot><Toggle label={tr('Fail2ban running')} checked={f.running} disabled onChange={() => undefined} /></> : null)}
    >
      {f && !f.installed ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-[0.6rem] px-[0.8rem]">
          <p className="text-[0.78rem] text-ink">{tr('Fail2ban is not installed. It bans addresses that keep failing to log in.')}</p>
          <Btn variant="primary" size="md" disabled={!canManage || !f.packageManager} onClick={onInstall} icon={<Download className="h-[0.9rem] w-[0.9rem]" />}>
            {tr('Install Fail2ban')}
          </Btn>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-[0.55rem] pt-[0.5rem] pb-[0.55rem]">
          <div role="tablist" className="grid shrink-0 grid-cols-3 overflow-hidden rounded-[0.3rem] border border-line">
            {(
              [
                ['jails', `Jails (${f?.jails.length ?? 0})`],
                ['blocked', `Blocked IPs${f?.banned.length ? ` (${f.banned.length})` : ''}`],
                ['settings', 'Settings'],
              ] as [Tab, string][]
            ).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-[1.85rem] border-r border-line text-[0.72rem] last:border-r-0 ${tab === k ? 'bg-brand-deep text-white' : 'text-ink hover:text-white'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="mt-[0.4rem] min-h-0 flex-1 overflow-y-auto">
            {tab === 'jails' && (
              <table className="w-full table-fixed text-left text-[0.72rem]">
                <colgroup>
                  <col />
                  <col className="w-[4.6rem]" />
                  <col className="w-[3.6rem]" />
                  <col className="w-[3.2rem]" />
                  <col className="w-[2.6rem]" />
                </colgroup>
                <thead className="text-ink-2">
                  <tr className="h-[1.6rem] border-b border-line">
                    <th className="pl-[0.3rem] font-normal">{tr('Jail')}</th>
                    <th className="font-normal">{tr('Status')}</th>
                    <th className="font-normal">{tr('Banned')}</th>
                    <th className="font-normal">{tr('Total')}</th>
                    <th className="text-right font-normal">{tr('Off')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(f?.jails ?? []).map((j) => (
                    <tr key={j.name} className="h-[1.85rem] text-ink" title={tr('{v1} tries in {v2} min → banned {v3} min', { v1: j.maxRetry ?? '?', v2: j.findTimeMin ?? '?', v3: j.banTimeMin ?? '?' })}>
                      <td className="truncate pl-[0.3rem] text-white">{j.name}</td>
                      <td>
                        <StatusDot tone="green">{tr('Active')}</StatusDot>
                      </td>
                      <td>{j.banned}</td>
                      <td>{j.totalBanned}</td>
                      <td className="text-right">
                        <button type="button" aria-label={tr('Turn off the {name} jail', { name: j.name })} disabled={locked} onClick={() => onJail(j.name, false)} className="inline-flex h-[1.4rem] w-[1.8rem] items-center justify-center rounded-[0.25rem] border border-red/60 bg-[#5a1422] text-[#ff8a9a] hover:bg-[#7a1a2e] disabled:opacity-40">
                          <Power className="h-[0.75rem] w-[0.75rem]" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {f && !f.jails.length && (
                    <tr>
                      <td colSpan={5} className="py-[0.8rem] text-center text-muted">
                        {f.running ? tr('No jails are on.') : tr('Fail2ban is not running.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
            {tab === 'blocked' && (
              <table className="w-full table-fixed text-left text-[0.72rem]">
                <thead className="text-ink-2">
                  <tr className="h-[1.6rem] border-b border-line">
                    <th className="pl-[0.3rem] font-normal">{tr('IP')}</th>
                    <th className="font-normal">{tr('Jail')}</th>
                    <th className="font-normal">{tr('Until')}</th>
                    <th className="w-[2.6rem]"><span className="sr-only">{tr('Unban')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {(f?.banned ?? []).map((b) => (
                    <tr key={`${b.jail}-${b.ip}`} className="h-[1.75rem] text-ink">
                      <td className="truncate pl-[0.3rem] text-white">{b.ip}</td>
                      <td>{b.jail}</td>
                      <td>{b.expiresAt ? t(b.expiresAt) : tr('Permanent')}</td>
                      <td className="text-right">
                        <button type="button" aria-label={tr('Unban {ip}', { ip: b.ip })} disabled={!canManage} onClick={() => onUnban(b.ip)} className="text-red disabled:opacity-40">
                          <Trash2 className="h-[0.8rem] w-[0.8rem]" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!f?.banned.length && (
                    <tr>
                      <td colSpan={4} className="py-[0.8rem] text-center text-muted">
                        {tr('Nobody is banned right now.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
            {tab === 'settings' && (
              <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] items-center gap-y-[0.3rem] text-[0.72rem] text-ink">
                <span>{tr('Ban time (minutes)')}</span>
                <input aria-label={tr('Ban time')} className={input} value={v.ban} disabled={locked} onChange={(e) => setV({ ...v, ban: e.target.value.replace(/\D/g, '') })} />
                <span>{tr('Find time (minutes)')}</span>
                <input aria-label={tr('Find time')} className={input} value={v.find} disabled={locked} onChange={(e) => setV({ ...v, find: e.target.value.replace(/\D/g, '') })} />
                <span>{tr('Max retry')}</span>
                <input aria-label={tr('Max retry')} className={input} value={v.retry} disabled={locked} onChange={(e) => setV({ ...v, retry: e.target.value.replace(/\D/g, '') })} />
                <span>{tr('Never ban')}</span>
                <input aria-label={tr('Never ban')} className={input} value={v.ignore} placeholder="192.168.1.0/24 …" disabled={locked} onChange={(e) => setV({ ...v, ignore: e.target.value })} />
                <span />
                <Btn variant="primary" disabled={locked || !Number(v.ban) || !Number(v.find) || !Number(v.retry)} onClick={() => onDefaults({ banTimeMin: Number(v.ban), findTimeMin: Number(v.find), maxRetry: Number(v.retry), ignoreIp: v.ignore.split(/[\s,]+/).filter(Boolean) })}>
                  {tr('Save defaults')}
                </Btn>
              </div>
            )}
          </div>
          <div className="mt-[0.4rem] grid shrink-0 grid-cols-1 lg:grid-cols-[1fr_1.15fr_1fr] gap-[0.35rem]">
            <Btn variant="primary" disabled={locked || !f?.available.length} onClick={onAddJail} icon={<Plus className="h-[0.9rem] w-[0.9rem]" />}>
              {tr('Add Jail')}
            </Btn>
            <Btn disabled={!canManage} onClick={onEdit} icon={<Pencil className="h-[0.85rem] w-[0.85rem]" />}>
              {tr('Edit Config')}
            </Btn>
            <Btn onClick={onLogs} icon={<FileText className="h-[0.85rem] w-[0.85rem]" />}>
              {tr('View Logs')}
            </Btn>
          </div>
        </div>
      )}
    </Panel>
  );
}
