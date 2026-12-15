// Author: RAUSHAN KUMAR CHAUDHARY
import { FileText, FolderClosed, Grid2x2, KeyRound, List, Search, Settings, ShieldCheck, UserRound, UsersRound } from 'lucide-react';
import { SelectInput } from '@/components/form/fields';
import { t as tr, tk } from '@/lib/i18n';

export type SmbTab = 'shares' | 'users' | 'groups' | 'permissions' | 'access' | 'settings' | 'logs';
export type SmbFilter = '' | 'active' | 'disabled' | 'guest' | 'connected';

const TABS: [SmbTab, string, typeof FolderClosed][] = [
  ['shares', tk('Shares'), FolderClosed],
  ['users', tk('Users'), UserRound],
  ['groups', tk('Groups'), UsersRound],
  ['permissions', tk('Permissions'), KeyRound],
  ['access', tk('Access Control'), ShieldCheck],
  ['settings', tk('Settings'), Settings],
  ['logs', tk('Logs'), FileText],
];

/** Page tabs plus search, list/grid view and the status filter for shares. */
export function SmbTabs({ tab, onTab, q, onQ, view, onView, filter, onFilter }: { tab: SmbTab; onTab: (t: SmbTab) => void; q: string; onQ: (q: string) => void; view: 'list' | 'grid'; onView: (v: 'list' | 'grid') => void; filter: SmbFilter; onFilter: (f: SmbFilter) => void }) {
  const vbtn = (v: 'list' | 'grid', Icon: typeof List) => (
    <button type="button" aria-label={tr('{v} view', { v })} aria-pressed={view === v} onClick={() => onView(v)} className={`flex h-[2.4rem] w-[2.6rem] items-center justify-center rounded-[0.4rem] border ${view === v ? 'border-brand bg-brand/25 text-white' : 'border-line-strong text-ink-2 hover:text-white'}`}>
      <Icon className="h-[1.05rem] w-[1.05rem]" />
    </button>
  );
  return (
    <div className="flex h-[3.1rem] items-center rounded-card border border-line bg-panel pr-[0.6rem]">
      <div role="tablist" className="flex h-full">
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => onTab(id)}
            className={`flex h-full items-center gap-[0.5rem] px-[1.05rem] text-[0.86rem] whitespace-nowrap first:rounded-l-card ${tab === id ? 'bg-[#0d3a8a] text-white shadow-[inset_0_-2px_0_#4fbffd]' : 'text-ink hover:bg-white/5'}`}
          >
            <Icon className="h-[1rem] w-[1rem]" /> {tr(label)}
          </button>
        ))}
      </div>
      <label className="relative ml-auto">
        <Search className="pointer-events-none absolute top-1/2 left-[0.7rem] h-[0.95rem] w-[0.95rem] -translate-y-1/2 text-ink-2" />
        <input value={q} onChange={(e) => onQ(e.target.value)} placeholder={tr('Search shares...')} aria-label={tr('Search shares')} className="h-[2.4rem] w-[13.2rem] max-lg:max-w-full rounded-[0.4rem] border border-line-strong bg-field pr-[0.6rem] pl-[2.2rem] text-[0.84rem] text-ink outline-none placeholder:text-muted focus:border-brand" />
      </label>
      <span className="ml-[0.6rem] flex gap-[0.35rem]">
        {vbtn('list', List)}
        {vbtn('grid', Grid2x2)}
      </span>
      <SelectInput aria-label={tr('Filter shares')} value={filter} onChange={(e) => onFilter(e.target.value as SmbFilter)} className="ml-[0.6rem] !h-[2.4rem] w-[7.4rem]">
        <option value="">{tr('Filter')}</option>
        <option value="active">{tr('Active')}</option>
        <option value="disabled">{tr('Disabled')}</option>
        <option value="guest">{tr('Guest access')}</option>
        <option value="connected">{tr('In use')}</option>
      </SelectInput>
    </div>
  );
}
