// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Boxes, ChevronDown, Container, FileCode2, HardDrive, LayoutGrid, Layers, List, Network, Plus, Search, Server, type LucideIcon } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t as tr, tk } from '@/lib/i18n';

export type DockerTab = 'containers' | 'images' | 'volumes' | 'networks' | 'stacks' | 'compose' | 'registries';
export type CreateKind = 'container' | 'pull' | 'stack' | 'compose' | 'volume' | 'network' | 'registry' | 'cleanup';

const TABS: [DockerTab, string, LucideIcon][] = [
  ['containers', tk('Containers'), Layers],
  ['images', tk('Images'), Boxes],
  ['volumes', tk('Volumes'), HardDrive],
  ['networks', tk('Networks'), Network],
  ['stacks', tk('Stacks'), Container],
  ['compose', tk('Compose'), FileCode2],
  ['registries', tk('Registries'), Server],
];

/** Section tabs, search, view toggle, state filter and the Create split button. */
export function DockerTabs({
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
  tab: DockerTab;
  onTab: (t: DockerTab) => void;
  q: string;
  onQ: (q: string) => void;
  view: 'list' | 'grid';
  onView: (v: 'list' | 'grid') => void;
  filter: string;
  onFilter: (f: string) => void;
  onCreate: (k: CreateKind) => void;
}) {
  return (
    <div className="flex h-[2.7rem] items-center gap-[0.6rem] rounded-card border border-line bg-panel pr-[0.5rem] max-lg:h-auto max-lg:gap-[0.45rem] max-lg:pb-[0.5rem] max-lg:pl-[0.5rem]">
      {/* Phones: the tabs are one row that scrolls sideways; the tools sit on the row below. */}
      <div role="tablist" className="scrollbar-none flex h-full flex-nowrap max-lg:-ml-[0.5rem] max-lg:h-[2.6rem] max-lg:w-[calc(100%+1rem)] max-lg:max-w-none max-lg:overflow-x-auto max-lg:border-b max-lg:border-line">
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => onTab(id)}
            className={`flex h-full shrink-0 flex-nowrap items-center gap-[0.45rem] px-[0.8rem] text-[0.8rem] whitespace-nowrap ${tab === id ? 'bg-brand/10 font-medium text-brand-2 shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink hover:text-white'}`}
          >
            <Icon className="h-[1rem] w-[1rem]" /> {tr(label)}
          </button>
        ))}
      </div>
      <label className="relative ml-auto h-[2rem] w-[10rem] max-lg:ml-0 max-lg:min-w-[8rem] max-lg:flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-[0.65rem] h-[0.9rem] w-[0.9rem] -translate-y-1/2 text-ink-2" />
        <input value={q} onChange={(e) => onQ(e.target.value)} placeholder={tr('Search {tab}...', { tab })} aria-label={tr('Search {tab}', { tab })} className="h-full w-full rounded-[0.35rem] border border-line-strong bg-field pl-[2rem] text-[0.76rem] text-ink outline-none placeholder:text-muted focus:border-brand" />
      </label>
      {(['list', 'grid'] as const).map((v) => (
        <button key={v} type="button" aria-label={tr('{v} view', { v })} aria-pressed={view === v} onClick={() => onView(v)} className={`flex h-[2rem] w-[2.2rem] items-center justify-center rounded-[0.35rem] border ${view === v ? 'border-brand bg-brand/15 text-white' : 'border-line-strong text-ink-2'}`}>
          {v === 'list' ? <List className="h-[0.95rem] w-[0.95rem]" /> : <LayoutGrid className="h-[0.95rem] w-[0.95rem]" />}
        </button>
      ))}
      <span className="relative h-[2rem]">
        <select aria-label={tr('Filter')} value={filter} onChange={(e) => onFilter(e.target.value)} className="h-full w-[5.6rem] appearance-none rounded-[0.35rem] border border-line-strong bg-field pr-[1.6rem] pl-[0.6rem] text-[0.76rem] text-ink outline-none">
          <option value="">{tr('Filter')}</option>
          <option value="compose">{tr('In a stack')}</option>
          <option value="standalone">{tr('Standalone')}</option>
          <option value="ports">{tr('Publishes ports')}</option>
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-[0.45rem] h-[0.85rem] w-[0.85rem] -translate-y-1/2 text-ink-2" />
      </span>
      <div className="flex h-[2rem] flex-nowrap max-lg:w-full">
        <button type="button" onClick={() => onCreate('container')} className="flex h-full items-center justify-center gap-[0.45rem] rounded-l-[0.35rem] bg-brand-deep px-[0.8rem] text-[0.78rem] font-medium whitespace-nowrap text-white hover:bg-brand max-lg:flex-1">
          <Plus className="h-[0.95rem] w-[0.95rem]" /> {tr('Create Container')}
        </button>
        <MenuButton label={tr('More create options')} trigger={<ChevronDown className="h-[0.9rem] w-[0.9rem]" />} wrapperClassName="relative flex h-full" className="flex h-full items-center rounded-r-[0.35rem] border-l border-white/20 bg-brand-deep px-[0.45rem] text-white hover:bg-brand max-lg:px-[0.8rem]" menuClassName="w-[12rem]">
          {(close) =>
            (
              [
                ['container', 'Create container'],
                ['pull', 'Pull image'],
                ['stack', 'Deploy stack'],
                ['compose', 'Import compose file'],
                ['volume', 'Create volume'],
                ['network', 'Create network'],
                ['registry', 'Sign in to a registry'],
                ['cleanup', 'Clean up…'],
              ] as [CreateKind, string][]
            ).map(([k, l]) => (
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
                {l}
              </button>
            ))
          }
        </MenuButton>
      </div>
    </div>
  );
}
