// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import {
  Camera,
  ChevronDown,
  Disc3,
  Database,
  LayoutGrid,
  LayoutTemplate,
  List,
  Monitor,
  Network,
  Plus,
  Search,
  type LucideIcon,
} from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t as tr, tk } from '@/lib/i18n';

export type VmsTab = 'vms' | 'templates' | 'snapshots' | 'isos' | 'networks' | 'pools';
export type CreateKind = 'vm' | 'import' | 'iso' | 'network' | 'pool';

const TABS: [VmsTab, string, LucideIcon][] = [
  ['vms', tk('Virtual Machines'), Monitor],
  ['templates', tk('Templates'), LayoutTemplate],
  ['snapshots', tk('Snapshots'), Camera],
  ['isos', 'ISOs', Disc3],
  ['networks', tk('Networks'), Network],
  ['pools', tk('Storage Locations'), Database],
];
const CREATE: [CreateKind, string][] = [
  ['vm', tk('Create VM')],
  ['import', tk('Import VM (existing disk)')],
  ['iso', tk('Download ISO')],
  ['network', tk('Add network')],
  ['pool', tk('Add storage location')],
];

/** Section tabs, search, list/grid toggle, state filter and the Create VM split button. */
export function VmsTabs({
  tab,
  onTab,
  q,
  onQ,
  view,
  onView,
  filter,
  onFilter,
  onCreate,
}: {
  tab: VmsTab;
  onTab: (t: VmsTab) => void;
  q: string;
  onQ: (q: string) => void;
  view: 'list' | 'grid';
  onView: (v: 'list' | 'grid') => void;
  filter: string;
  onFilter: (f: string) => void;
  onCreate: (k: CreateKind) => void;
}) {
  return (
    <div className="flex h-[2.75rem] items-center gap-[0.6rem] rounded-card border border-line bg-panel pr-[0.5rem] max-lg:h-auto max-lg:gap-[0.45rem] max-lg:pb-[0.5rem] max-lg:pl-[0.5rem]">
      {/* Phones: the tabs are one row that scrolls sideways; the tools sit on the row below. */}
      <div
        role="tablist"
        className="scrollbar-none flex h-full flex-nowrap max-lg:-ml-[0.5rem] max-lg:h-[2.6rem] max-lg:w-[calc(100%+1rem)] max-lg:max-w-none max-lg:overflow-x-auto max-lg:border-b max-lg:border-line"
      >
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => onTab(id)}
            className={`flex h-full shrink-0 flex-nowrap items-center gap-[0.5rem] px-[0.95rem] text-[0.8rem] whitespace-nowrap ${tab === id ? 'bg-brand/10 font-medium text-brand-2 shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink hover:text-white'}`}
          >
            <Icon className="h-[1rem] w-[1rem]" /> {tr(label)}
          </button>
        ))}
      </div>
      <label className="relative ml-auto h-[2rem] w-[12.3rem] max-lg:ml-0 max-lg:min-w-[8rem] max-lg:flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-[0.65rem] h-[0.9rem] w-[0.9rem] -translate-y-1/2 text-ink-2" />
        <input
          value={q}
          onChange={(e) => onQ(e.target.value)}
          placeholder={tab === 'vms' ? tr('Search VMs...') : tr('Search...')}
          aria-label={tr('Search')}
          className="h-full w-full rounded-[0.35rem] border border-line-strong bg-field pl-[2rem] text-[0.76rem] text-ink outline-none placeholder:text-muted focus:border-brand"
        />
      </label>
      <div className="flex h-[2rem] flex-nowrap overflow-hidden rounded-[0.35rem] border border-line-strong">
        {(['list', 'grid'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-label={tr('{v} view', { v })}
            aria-pressed={view === v}
            onClick={() => onView(v)}
            className={`flex h-full w-[2.2rem] items-center justify-center ${view === v ? 'bg-brand-deep text-white' : 'text-ink-2 hover:text-white'}`}
          >
            {v === 'list' ? (
              <List className="h-[0.95rem] w-[0.95rem]" />
            ) : (
              <LayoutGrid className="h-[0.95rem] w-[0.95rem]" />
            )}
          </button>
        ))}
      </div>
      <span className="relative h-[2rem]">
        <select
          aria-label={tr('Filter')}
          value={filter}
          onChange={(e) => onFilter(e.target.value)}
          className="h-full w-[4.9rem] appearance-none rounded-[0.35rem] border border-line-strong bg-field pr-[1.6rem] pl-[0.7rem] text-[0.76rem] text-ink outline-none"
        >
          <option value="">{tr('Filter')}</option>
          <option value="linux">{tr('Linux')}</option>
          <option value="windows">{tr('Windows')}</option>
          <option value="autostart">{tr('Autostart')}</option>
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-[0.45rem] h-[0.85rem] w-[0.85rem] -translate-y-1/2 text-ink-2" />
      </span>
      <div className="flex h-[2rem] flex-nowrap max-lg:w-full">
        <button
          type="button"
          onClick={() => onCreate('vm')}
          className="flex h-full items-center justify-center gap-[0.5rem] rounded-l-[0.35rem] bg-brand-deep px-[1rem] text-[0.78rem] font-medium whitespace-nowrap text-white hover:bg-brand max-lg:flex-1"
        >
          <Plus className="h-[0.95rem] w-[0.95rem]" /> {tr('Create VM')}
        </button>
        <MenuButton
          label={tr('More create options')}
          trigger={<ChevronDown className="h-[0.9rem] w-[0.9rem]" />}
          wrapperClassName="relative flex h-full"
          className="flex h-full items-center rounded-r-[0.35rem] border-l border-white/20 bg-brand-deep px-[0.5rem] text-white hover:bg-brand max-lg:px-[0.8rem]"
          menuClassName="w-[13rem]"
        >
          {(close) =>
            CREATE.map(([k, l]) => (
              <button
                key={k}
                role="menuitem"
                type="button"
                className={menuItem}
                onClick={() => {
                  close();
                  onCreate(k);
                }}
              >
                {tr(l)}
              </button>
            ))
          }
        </MenuButton>
      </div>
    </div>
  );
}
