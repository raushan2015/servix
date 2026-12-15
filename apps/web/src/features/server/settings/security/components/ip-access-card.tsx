// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BannedIp, FirewallRule } from '@servix/types';
import { Plus, ShieldBan, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

type Tab = 'allowed' | 'blocked';
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '—');
const left = (iso: string | null, now: number) => {
  if (!iso) return 'Permanent';
  const m = Math.max(0, Math.round((Date.parse(iso) - now) / 60_000));
  return m >= 1440 ? `${Math.round(m / 1440)} day${m >= 2880 ? 's' : ''}` : m >= 60 ? `${Math.round(m / 60)} hours` : `${m} min`;
};

interface Row {
  ip: string;
  added: string | null;
  reason: string;
  expires: string;
  rule?: FirewallRule;
  ban?: BannedIp;
}

/** Allowed / Blocked IP addresses: firewall rules for a source address, plus Fail2ban bans. */
export function IpAccessCard({ rules, bans, now, canManage, onAdd, onRemoveRule, onUnban, onImportExport }: { rules: FirewallRule[]; bans: BannedIp[]; now: number; canManage: boolean; onAdd: (tab: Tab) => void; onRemoveRule: (r: FirewallRule) => void; onUnban: (ip: string) => void; onImportExport: () => void }) {
  const [tab, setTab] = useState<Tab>('blocked');
  const bySource = rules.filter((r) => r.source && !r.port);
  const allowed: Row[] = bySource.filter((r) => r.action === 'allow').map((r) => ({ ip: r.source!, added: null, reason: r.description || 'Firewall rule', expires: 'Permanent', rule: r }));
  const blocked: Row[] = [...bySource.filter((r) => r.action !== 'allow').map((r) => ({ ip: r.source!, added: null, reason: r.description || 'Firewall rule', expires: 'Permanent', rule: r })), ...bans.map((b) => ({ ip: b.ip, added: b.bannedAt, reason: `Fail2ban (${b.jail})`, expires: left(b.expiresAt, now), ban: b }))];
  const rows = tab === 'allowed' ? allowed : blocked;
  return (
    <Panel
      icon={ShieldBan}
      title={t('Allowed / Blocked IP Addresses')}
      subtitle={t('Manage IP address allowlist and blocklist.')}
      tight
      actions={
        <>
          <Btn disabled={!canManage} onClick={() => onAdd(tab)} icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}>
            {t('Add IP')}
          </Btn>
          <Btn onClick={onImportExport}>{t('Import / Export')}</Btn>
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col px-[0.55rem] pt-[0.3rem] pb-[0.4rem]">
        <div role="tablist" className="grid w-[17.4rem] max-lg:max-w-full shrink-0 grid-cols-2 gap-[0.2rem]">
          {(['allowed', 'blocked'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-[1.4rem] rounded-[0.3rem] text-[0.7rem] ${tab === k ? 'bg-brand-deep text-white' : 'text-ink hover:text-white'}`}>
              {k === 'allowed' ? t('Allowed IPs ({length})', { length: allowed.length }) : t('Blocked IPs ({length})', { length: blocked.length })}
            </button>
          ))}
        </div>
        <div className="mt-[0.2rem] min-h-0 flex-1 overflow-y-auto border-t border-line">
          <table className="w-full table-fixed text-left text-[0.7rem]">
            <colgroup>
              <col className="w-[7rem]" />
              <col className="w-[6.2rem]" />
              <col />
              <col className="w-[5rem]" />
              <col className="w-[2.6rem]" />
            </colgroup>
            <thead className="text-ink-2">
              <tr className="h-[1.35rem]">
                <th className="pl-[0.3rem] font-normal">{t('IP Address')}</th>
                <th className="font-normal">{t('Added')}</th>
                <th className="font-normal">{t('Reason')}</th>
                <th className="font-normal">{t('Expires')}</th>
                <th className="relative font-normal"><span className="sr-only">{t('Remove')}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.ip}-${r.reason}`} className="h-[1.45rem] text-ink">
                  <td className="truncate pl-[0.3rem] text-white">{r.ip}</td>
                  <td>{when(r.added)}</td>
                  <td className="truncate">{r.reason}</td>
                  <td>{r.expires}</td>
                  <td className="text-right">
                    <button type="button" aria-label={r.ban ? t('Unban {ip}', { ip: r.ip }) : t('Remove {ip}', { ip: r.ip })} disabled={!canManage} onClick={() => (r.ban ? onUnban(r.ip) : r.rule && onRemoveRule(r.rule))} className="text-red disabled:opacity-40">
                      {r.ban ? <Undo2 className="h-[0.8rem] w-[0.8rem]" /> : <Trash2 className="h-[0.8rem] w-[0.8rem]" />}
                    </button>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={5} className="py-[0.4rem] pl-[0.3rem] text-muted">
                    {tab === 'allowed' ? t('No address-wide allow rules.') : t('Nothing is blocked.')}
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
