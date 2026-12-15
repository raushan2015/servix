// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostUser } from '@servix/types';
import { Plus, User } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Badge, StatusDot } from '../../components/status-dot';
import { Panel } from '../../components/panel';
import { FilterTabs } from './filter-tabs';
import { SearchBox } from './search-box';
import { UserAvatar } from './user-avatar';
import { UserRowMenu, type UserAction } from './user-row-menu';
import { t } from '@/lib/i18n';

type Filter = 'all' | 'regular' | 'system' | 'sudo';
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric' }) : '-');
const hm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');

/** Accounts people can log in with (plus system accounts that have a shell). */
export const visibleUser = (u: HostUser) => !u.system || u.uid === 0 || u.loginShell || u.uid >= 65534;

/** System Users: search, filter, table with row actions. */
export function UsersCard({ users, selected, canManage, onSelect, onAdd, onAction }: { users: HostUser[]; selected: string | null; canManage: boolean; onSelect: (n: string) => void; onAdd: () => void; onAction: (u: HostUser, a: UserAction) => void }) {
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filter>('all');
  const base = users.filter(visibleUser);
  const count = (x: Filter) => base.filter((u) => (x === 'all' ? true : x === 'regular' ? !u.system : x === 'system' ? u.system : u.sudo)).length;
  const rows = base.filter((u) => (f === 'all' ? true : f === 'regular' ? !u.system : f === 'system' ? u.system : u.sudo)).filter((u) => !q || `${u.name} ${u.fullName} ${u.groups.join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Panel
      icon={User}
      title={t('System Users')}
      subtitle={t('Manage local users, their permissions, home directories and access settings.')}
      tight
      actions={
        <Btn size="md" variant="primary" disabled={!canManage} onClick={onAdd} icon={<Plus className="h-[0.9rem] w-[0.9rem]" />}>
          {t('Add User')}
        </Btn>
      }
    >
      <div className="flex shrink-0 items-center gap-[0.6rem] px-[0.55rem] pt-[0.55rem]">
        <SearchBox value={q} onChange={setQ} placeholder={t('Search users...')} label={t('Search users')} />
        <FilterTabs<Filter>
          value={f}
          onChange={setF}
          tabs={[
            ['all', 'All', count('all')],
            ['regular', 'Regular', count('regular')],
            ['system', 'System', count('system')],
            ['sudo', 'Sudo', count('sudo')],
          ]}
        />
      </div>
      <div className="mx-[0.55rem] mt-[0.45rem] mb-[0.5rem] min-h-0 flex-1 overflow-y-auto">
        <table className="w-full table-fixed text-left text-[0.72rem]">
          <colgroup>
            <col className="w-[5.6rem]" />
            <col className="w-[4.1rem]" />
            <col className="w-[5rem]" />
            <col className="w-[4.4rem]" />
            <col className="w-[6.1rem]" />
            <col className="w-[5.6rem]" />
            <col className="w-[5rem]" />
            <col className="w-[4.1rem]" />
            <col />
          </colgroup>
          <thead className="sticky top-0 z-[1] bg-panel text-ink-2">
            <tr className="h-[1.9rem] border-b border-line">
              <th className="font-normal">{t('Username')}</th>
              <th className="font-normal">{t('Type')}</th>
              <th className="font-normal">{t('Full Name')}</th>
              <th className="font-normal">{t('Groups')}</th>
              <th className="font-normal">{t('Home Directory')}</th>
              <th className="font-normal">{t('Shell')}</th>
              <th className="font-normal">{t('Status')}</th>
              <th className="font-normal">{t('Last Login')}</th>
              <th className="text-center font-normal">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => {
              const active = !u.locked && u.loginShell;
              return (
                <tr key={u.name} onClick={() => onSelect(u.name)} className={`h-[2.2rem] cursor-pointer border-b border-line/60 text-ink ${selected === u.name ? 'bg-brand/10' : 'hover:bg-white/[0.03]'}`}>
                  <td>
                    <span className="flex items-center gap-[0.45rem] text-white">
                      <UserAvatar name={u.name} />
                      <span className="truncate">{u.name}</span>
                    </span>
                  </td>
                  <td>{u.system ? <Badge tone="red" solid>{t('System')}</Badge> : <Badge tone="blue">{t('Regular')}</Badge>}</td>
                  <td className="truncate" title={u.fullName}>
                    {u.fullName || '-'}
                  </td>
                  <td className="truncate" title={[u.primaryGroup, ...u.groups].filter(Boolean).join(', ')}>
                    {u.groups.length ? u.groups.slice(0, 2).join(', ') : (u.primaryGroup ?? '-')}
                  </td>
                  <td className="truncate" title={u.home}>
                    {u.home}
                  </td>
                  <td className="truncate" title={u.shell}>
                    {u.shell}
                  </td>
                  <td>
                    <StatusDot tone={active ? 'green' : 'gray'}>{u.locked ? t('Disabled') : active ? t('Active') : t('Inactive')}</StatusDot>
                  </td>
                  <td className="leading-[0.95rem]" title={u.lastLoginFrom ? t('from {lastLoginFrom}', { lastLoginFrom: u.lastLoginFrom }) : undefined}>
                    {when(u.lastLogin)}
                    <br />
                    {hm(u.lastLogin)}
                  </td>
                  <td className="text-center" onClick={(e) => e.stopPropagation()}>
                    <UserRowMenu u={u} canManage={canManage} onAction={(a) => onAction(u, a)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
