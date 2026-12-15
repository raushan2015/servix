// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationCategory, AutomationSummary } from '@servix/types';
import { Copy, MoreVertical, Play, Power, Search, ShieldAlert, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/features/server/settings/components/status-dot';
import { t } from '@/lib/i18n';
import {
  AUTOMATION_CATEGORIES,
  automationStatusBadge,
  categoryMeta,
  scheduleSummary,
} from '../automations-format';

export interface ScriptListFilters {
  search: string;
  state: 'all' | 'active' | 'paused' | 'draft' | 'running' | 'failed';
  category: AutomationCategory | '';
  sort: 'name' | 'updated' | 'last_run' | 'next_run';
}

export function ScriptListPane({
  automations,
  selectedId,
  filters,
  canEdit,
  canRun,
  canPublish,
  onSelect,
  onFilterChange,
  onRun,
  onDuplicate,
  onToggle,
  onDelete,
}: {
  automations: AutomationSummary[];
  selectedId: string | null;
  filters: ScriptListFilters;
  canEdit: boolean;
  canRun: boolean;
  canPublish: boolean;
  onSelect: (id: string) => void;
  onFilterChange: (patch: Partial<ScriptListFilters>) => void;
  onRun: (a: AutomationSummary) => void;
  onDuplicate: (a: AutomationSummary) => void;
  onToggle: (a: AutomationSummary) => void;
  onDelete: (a: AutomationSummary) => void;
}) {
  const [showFilters, setShowFilters] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);

  return (
    <section className="flex min-h-0 flex-col rounded-[0.6rem] border border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line px-[0.8rem] py-[0.65rem]">
        <div className="flex items-center gap-[0.45rem]">
          <h2 className="text-[0.84rem] font-semibold text-white">{t('Automation Scripts')}</h2>
          <span className="inline-flex h-[1.25rem] min-w-[1.25rem] items-center justify-center rounded-full bg-panel-3 px-[0.35rem] text-[0.66rem] font-medium text-ink-2 tabular-nums">
            {automations.length}
          </span>
        </div>
        <button
          type="button"
          aria-label={t('Toggle filters')}
          onClick={() => setShowFilters((v) => !v)}
          className={`flex h-[1.75rem] w-[1.75rem] items-center justify-center rounded-[0.35rem] border transition-colors ${
            showFilters || filters.state !== 'all' || filters.category
              ? 'border-brand/60 bg-brand/15 text-brand-2'
              : 'border-line-strong bg-panel-2 text-muted hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-[0.85rem] w-[0.85rem]" />
        </button>
      </div>

      <div className="space-y-[0.45rem] border-b border-line-soft px-[0.7rem] py-[0.55rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-[0.55rem] h-[0.85rem] w-[0.85rem] -translate-y-1/2 text-subtle" />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onFilterChange({ search: e.target.value })}
            placeholder={t('Search scripts...')}
            aria-label={t('Search scripts')}
            className="h-[1.95rem] w-full rounded-[0.4rem] border border-line-strong bg-field pr-[0.55rem] pl-[1.85rem] text-[0.74rem] text-white placeholder:text-subtle focus:border-brand focus:outline-none"
          />
        </div>

        {showFilters && (
          <div className="grid grid-cols-2 gap-[0.35rem] pt-[0.1rem]">
            <select
              aria-label={t('Status filter')}
              value={filters.state}
              onChange={(e) => onFilterChange({ state: e.target.value as ScriptListFilters['state'] })}
              className="h-[1.75rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.4rem] text-[0.7rem] text-ink"
            >
              <option value="all">{t('All statuses')}</option>
              <option value="active">{t('Active')}</option>
              <option value="paused">{t('Paused')}</option>
              <option value="draft">{t('Draft')}</option>
              <option value="running">{t('Running')}</option>
              <option value="failed">{t('Failed')}</option>
            </select>
            <select
              aria-label={t('Category filter')}
              value={filters.category}
              onChange={(e) => onFilterChange({ category: e.target.value as AutomationCategory | '' })}
              className="h-[1.75rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.4rem] text-[0.7rem] text-ink"
            >
              <option value="">{t('All categories')}</option>
              {AUTOMATION_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.label)}
                </option>
              ))}
            </select>
            <select
              aria-label={t('Sort scripts')}
              value={filters.sort}
              onChange={(e) => onFilterChange({ sort: e.target.value as ScriptListFilters['sort'] })}
              className="col-span-2 h-[1.75rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.4rem] text-[0.7rem] text-ink"
            >
              <option value="name">{t('Sort: Name')}</option>
              <option value="updated">{t('Sort: Recently modified')}</option>
              <option value="last_run">{t('Sort: Last run')}</option>
              <option value="next_run">{t('Sort: Next scheduled run')}</option>
            </select>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-[0.35rem] overflow-y-auto p-[0.55rem]">
        {automations.length === 0 ? (
          <div className="rounded-[0.45rem] border border-dashed border-line-strong px-[0.75rem] py-[1.4rem] text-center text-[0.74rem] text-muted">
            {t('No automations match the current filters.')}
          </div>
        ) : (
          automations.map((a) => {
            const cat = categoryMeta(a.category);
            const Icon = cat.icon;
            const badge = automationStatusBadge(a);
            const selected = a.id === selectedId;
            return (
              <div
                key={a.id}
                className={`group relative rounded-[0.5rem] border transition-colors ${
                  selected
                    ? 'border-purple/80 bg-[#121936] shadow-[0_0_0_1px_rgba(160,89,251,0.3)]'
                    : 'border-line-soft bg-panel-2/70 hover:border-line-strong hover:bg-panel-2'
                }`}
              >
                <div className="flex items-start gap-[0.55rem] p-[0.55rem]">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuId(null);
                      onSelect(a.id);
                    }}
                    className="flex min-w-0 flex-1 items-start gap-[0.55rem] text-left"
                  >
                    <div
                      className={`mt-[0.05rem] flex h-[2rem] w-[2rem] shrink-0 items-center justify-center rounded-[0.42rem] border ${cat.tone}`}
                    >
                      <Icon className="h-[0.95rem] w-[0.95rem]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-[0.35rem]">
                        <span className="truncate text-[0.78rem] font-semibold text-white">{a.name}</span>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </div>
                      <p className="mt-[0.12rem] truncate text-[0.68rem] text-muted">{scheduleSummary(a.trigger)}</p>
                      <div className="mt-[0.2rem] flex flex-wrap items-center gap-[0.35rem] text-[0.62rem] text-subtle">
                        <span className="uppercase">{a.language}</span>
                        {a.publishedVersion !== null && <span>· v{a.publishedVersion}</span>}
                        {a.hasDraftChanges && <span className="text-amber">· {t('Draft changes')}</span>}
                        {a.privileged && (
                          <span className="inline-flex items-center gap-[0.15rem] text-amber">
                            <ShieldAlert className="h-[0.65rem] w-[0.65rem]" /> root
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="relative shrink-0">
                    <button
                      type="button"
                      aria-label={t('Script actions for {name}', { name: a.name })}
                      onClick={() => setMenuId((cur) => (cur === a.id ? null : a.id))}
                      className="flex h-[1.6rem] w-[1.4rem] items-center justify-center rounded-[0.3rem] text-subtle hover:bg-panel-3 hover:text-white"
                    >
                      <MoreVertical className="h-[0.85rem] w-[0.85rem]" />
                    </button>
                    {menuId === a.id && (
                      <div
                        role="menu"
                        className="absolute top-[1.7rem] right-0 z-30 w-[9.5rem] rounded-[0.45rem] border border-line-strong bg-panel py-[0.25rem] shadow-xl"
                      >
                        {canRun && a.publishedVersion !== null && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              onRun(a);
                            }}
                            className="flex w-full items-center gap-[0.45rem] px-[0.65rem] py-[0.38rem] text-left text-[0.72rem] text-ink hover:bg-panel-2"
                          >
                            <Play className="h-[0.78rem] w-[0.78rem] text-green" /> {t('Run Now')}
                          </button>
                        )}
                        {canPublish && a.publishedVersion !== null && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              onToggle(a);
                            }}
                            className="flex w-full items-center gap-[0.45rem] px-[0.65rem] py-[0.38rem] text-left text-[0.72rem] text-ink hover:bg-panel-2"
                          >
                            <Power className="h-[0.78rem] w-[0.78rem] text-brand-2" />{' '}
                            {a.enabled ? t('Disable') : t('Enable')}
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              onDuplicate(a);
                            }}
                            className="flex w-full items-center gap-[0.45rem] px-[0.65rem] py-[0.38rem] text-left text-[0.72rem] text-ink hover:bg-panel-2"
                          >
                            <Copy className="h-[0.78rem] w-[0.78rem]" /> {t('Duplicate')}
                          </button>
                        )}
                        {canPublish && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              onDelete(a);
                            }}
                            className="flex w-full items-center gap-[0.45rem] px-[0.65rem] py-[0.38rem] text-left text-[0.72rem] text-red hover:bg-red/10"
                          >
                            <Trash2 className="h-[0.78rem] w-[0.78rem]" /> {t('Delete')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
