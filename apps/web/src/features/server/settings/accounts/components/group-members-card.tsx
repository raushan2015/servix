// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostGroup, HostUser } from '@servix/types';
import { Plus, Trash2, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Badge } from '../../components/status-dot';
import { Panel } from '../../components/panel';
import { SearchBox } from './search-box';
import { t } from '@/lib/i18n';

/** Group Members of the selected group, with add/remove. */
export function GroupMembersCard({ groups, users, group, canManage, onGroup, onAdd, onRemove }: { groups: HostGroup[]; users: HostUser[]; group: string | null; canManage: boolean; onGroup: (g: string) => void; onAdd: () => void; onRemove: (user: string) => void }) {
  const [q, setQ] = useState('');
  const g = groups.find((x) => x.name === group);
  const members = (g?.members ?? []).map((m) => users.find((u) => u.name === m) ?? null).filter((u): u is HostUser => !!u);
  const rows = members.filter((u) => !q || `${u.name} ${u.fullName}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Panel icon={UsersRound} title={t('Group Members')} subtitle={t('Manage members of the selected group.')} tight className="h-[15rem] shrink-0">
      <div className="flex flex-1 flex-col gap-[0.45rem] px-[0.55rem] pt-[0.5rem] pb-[0.5rem]">
        <div className="flex gap-[0.5rem]">
          <select aria-label={t('Group')} value={group ?? ''} onChange={(e) => onGroup(e.target.value)} className="h-[1.85rem] min-w-0 flex-1 rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.5rem] text-[0.74rem] text-white">
            {groups.map((x) => (
              <option key={x.name} value={x.name}>
                {t('{name} (GID: {gid})', { name: x.name, gid: x.gid })}
              </option>
            ))}
          </select>
          {g && <span className="flex h-[1.85rem] items-center rounded-[0.3rem] border border-green/40 bg-green/10 px-[0.6rem] text-[0.72rem] whitespace-nowrap text-green">{g.system ? t('System Group') : t('Custom Group')}</span>}
        </div>
        <div className="flex gap-[0.5rem]">
          <SearchBox value={q} onChange={setQ} placeholder={t('Search members...')} label={t('Search members')} />
          <Btn variant="primary" disabled={!canManage || !g} onClick={onAdd} icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}>
            {t('Add Member')}
          </Btn>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <table className="w-full table-fixed text-left text-[0.72rem]">
            <colgroup>
              <col className="w-[5.8rem]" />
              <col />
              <col className="w-[4.6rem]" />
              <col className="w-[3.5rem]" />
            </colgroup>
            <thead className="sticky top-0 bg-panel text-ink-2">
              <tr className="h-[1.6rem] border-b border-line">
                <th className="font-normal">{t('Username')}</th>
                <th className="font-normal">{t('Full Name')}</th>
                <th className="font-normal">{t('Type')}</th>
                <th className="text-center font-normal">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const primary = u.gid === g?.gid;
                return (
                  <tr key={u.name} className="h-[2rem] text-ink">
                    <td className="truncate text-white">{u.name}</td>
                    <td className="truncate">{u.fullName || '—'}</td>
                    <td>{u.system ? <Badge tone="red" solid>{t('System')}</Badge> : <Badge tone="blue">{t('Regular')}</Badge>}</td>
                    <td className="text-center">
                      <button type="button" aria-label={t('Remove {name} from {name2}', { name: u.name, name2: g?.name })} title={primary ? t("{name} is {name2}'s primary group", { name: g?.name, name2: u.name }) : undefined} disabled={!canManage || primary} onClick={() => onRemove(u.name)} className="inline-flex h-[1.5rem] w-[1.9rem] items-center justify-center rounded-[0.3rem] border border-red/60 bg-[#5a1422] text-[#ff8a9a] hover:bg-[#7a1a2e] disabled:opacity-35">
                        <Trash2 className="h-[0.8rem] w-[0.8rem]" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={4} className="py-[0.8rem] text-center text-muted">
                    {t('No members')}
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
