// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostGroup } from '@servix/types';
import { Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Badge } from '../../components/status-dot';
import { Panel } from '../../components/panel';
import { FilterTabs } from './filter-tabs';
import { GroupRowMenu, type GroupAction } from './group-row-menu';
import { SearchBox } from './search-box';
import { t } from '@/lib/i18n';

type Filter = 'all' | 'system' | 'custom';

/** System Groups: search, filter, members count and what each is for. */
export function GroupsCard({ groups, selected, canManage, onSelect, onAdd, onAction }: { groups: HostGroup[]; selected: string | null; canManage: boolean; onSelect: (n: string) => void; onAdd: () => void; onAction: (g: HostGroup, a: GroupAction) => void }) {
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filter>('all');
  const rows = groups.filter((g) => (f === 'all' ? true : f === 'system' ? g.system : !g.system)).filter((g) => !q || `${g.name} ${g.description} ${g.members.join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Panel
      icon={Users}
      title={t('System Groups')}
      subtitle={t('Manage user groups and group memberships.')}
      tight
      actions={
        <Btn size="md" variant="primary" disabled={!canManage} onClick={onAdd} icon={<Plus className="h-[0.9rem] w-[0.9rem]" />}>
          {t('Add Group')}
        </Btn>
      }
    >
      <div className="flex shrink-0 items-center gap-[0.6rem] px-[0.55rem] pt-[0.5rem]">
        <SearchBox value={q} onChange={setQ} placeholder={t('Search groups...')} label={t('Search groups')} />
        <FilterTabs<Filter>
          value={f}
          onChange={setF}
          tabs={[
            ['all', 'All', groups.length],
            ['system', 'System', groups.filter((g) => g.system).length],
            ['custom', 'Custom', groups.filter((g) => !g.system).length],
          ]}
        />
        <span className="w-[6.4rem]" />
      </div>
      <div className="mx-[0.55rem] mt-[0.4rem] mb-[0.45rem] min-h-0 flex-1 overflow-y-auto">
        <table className="w-full table-fixed text-left text-[0.72rem]">
          <colgroup>
            <col className="w-[7.4rem]" />
            <col className="w-[5.6rem]" />
            <col className="w-[5.6rem]" />
            <col className="w-[5rem]" />
            <col />
            <col className="w-[3.5rem]" />
          </colgroup>
          <thead className="sticky top-0 z-[1] bg-panel text-ink-2">
            <tr className="h-[1.75rem] border-b border-line">
              <th className="font-normal">{t('Group Name')}</th>
              <th className="font-normal">{t('Type')}</th>
              <th className="font-normal">{t('GID')}</th>
              <th className="font-normal">{t('Members')}</th>
              <th className="font-normal">{t('Description')}</th>
              <th className="text-center font-normal">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.name} onClick={() => onSelect(g.name)} className={`h-[1.3rem] cursor-pointer text-ink ${selected === g.name ? 'bg-brand/10' : 'hover:bg-white/[0.03]'}`}>
                <td className="truncate text-white">{g.name}</td>
                <td>{g.system ? <Badge tone="red" solid>{t('System')}</Badge> : <Badge tone="blue">{t('Custom')}</Badge>}</td>
                <td>{g.gid}</td>
                <td>{g.members.length}</td>
                <td className="truncate" title={g.description}>
                  {g.description || '—'}
                  {g.sudo ? t(' · sudo') : ''}
                </td>
                <td className="text-center" onClick={(e) => e.stopPropagation()}>
                  <GroupRowMenu g={g} canManage={canManage} onAction={(a) => onAction(g, a)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
