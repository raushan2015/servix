// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationCategory, AutomationTemplate, AutomationVariable } from '@servix/types';
import { CheckCircle2, FileCode2, Plus, Search, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { t } from '@/lib/i18n';
import { AUTOMATION_CATEGORIES, LANGUAGE_LABELS, categoryMeta } from '../automations-format';

export function TemplatesTab({
  templates,
  loading,
  canEdit,
  onUseTemplate,
}: {
  templates: AutomationTemplate[];
  loading: boolean;
  canEdit: boolean;
  onUseTemplate: (tpl: AutomationTemplate, vars: AutomationVariable[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<AutomationCategory | ''>('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [paramEdits, setParamEdits] = useState<Record<string, Record<string, string>>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter(
      (tpl) =>
        (!category || tpl.category === category) &&
        (!q || tpl.name.toLowerCase().includes(q) || tpl.description.toLowerCase().includes(q)),
    );
  }, [templates, search, category]);

  const preview = filtered.find((x) => x.id === previewId) ?? filtered[0] ?? null;
  const currentVars = (tpl: AutomationTemplate): AutomationVariable[] => {
    const overrides = paramEdits[tpl.id] ?? {};
    return tpl.variables.map((v) => ({ key: v.key, value: overrides[v.key] ?? v.defaultValue }));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[0.6rem]">
      <div className="flex flex-wrap items-center gap-[0.5rem] rounded-[0.55rem] border border-line bg-panel px-[0.8rem] py-[0.55rem]">
        <div className="relative flex-1 min-w-[14rem]">
          <Search className="pointer-events-none absolute top-1/2 left-[0.55rem] h-[0.82rem] w-[0.82rem] -translate-y-1/2 text-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search templates...')}
            aria-label={t('Search templates')}
            className="h-[1.9rem] w-full rounded-[0.35rem] border border-line-strong bg-field pr-[0.5rem] pl-[1.8rem] text-[0.74rem] text-white"
          />
        </div>
        <select
          aria-label={t('Filter templates by category')}
          value={category}
          onChange={(e) => setCategory(e.target.value as AutomationCategory | '')}
          className="h-[1.9rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.5rem] text-[0.74rem] text-white"
        >
          <option value="">{t('All categories')}</option>
          {AUTOMATION_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {t(c.label)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-[0.7rem] lg:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="grid content-start gap-[0.65rem] overflow-y-auto sm:grid-cols-2">
          {loading ? (
            <p className="col-span-full py-[2rem] text-center text-[0.76rem] text-muted">{t('Loading templates...')}</p>
          ) : (
            filtered.map((tpl) => {
              const cat = categoryMeta(tpl.category);
              const Icon = cat.icon;
              const active = preview?.id === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className={`flex flex-col justify-between rounded-[0.55rem] border p-[0.8rem] transition-colors ${
                    active ? 'border-purple bg-[#121936]' : 'border-line bg-panel hover:border-line-strong'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-[0.5rem]">
                      <div className={`flex h-[2rem] w-[2rem] items-center justify-center rounded-[0.42rem] border ${cat.tone}`}>
                        <Icon className="h-[1rem] w-[1rem]" />
                      </div>
                      <div className="flex flex-wrap items-center gap-[0.3rem]">
                        <Badge tone="blue">{LANGUAGE_LABELS[tpl.language]}</Badge>
                        {tpl.privileged ? (
                          <Badge tone="amber">
                            <span className="inline-flex items-center gap-[0.2rem]">
                              <ShieldAlert className="h-[0.68rem] w-[0.68rem]" /> root
                            </span>
                          </Badge>
                        ) : (
                          <Badge tone="green">{t('Unprivileged')}</Badge>
                        )}
                      </div>
                    </div>
                    <h3 className="mt-[0.55rem] text-[0.84rem] font-semibold text-white">{t(tpl.name)}</h3>
                    <p className="mt-[0.2rem] text-[0.74rem] text-muted">{t(tpl.description)}</p>
                    {tpl.prerequisites.length > 0 && (
                      <p className="mt-[0.35rem] text-[0.66rem] text-subtle">
                        {t('Requires: {deps}', { deps: tpl.prerequisites.join(', ') })}
                      </p>
                    )}
                  </div>

                  <div className="mt-[0.7rem] flex items-center justify-between gap-[0.45rem] border-t border-line-soft pt-[0.55rem]">
                    <button
                      type="button"
                      onClick={() => setPreviewId(tpl.id)}
                      className="text-[0.72rem] font-medium text-brand-2 hover:underline"
                    >
                      {t('Configure & Preview')}
                    </button>
                    {canEdit && (
                      <Btn
                        variant="primary"
                        size="xs"
                        icon={<Plus className="h-[0.75rem] w-[0.75rem]" />}
                        onClick={() => onUseTemplate(tpl, currentVars(tpl))}
                      >
                        {t('Use as Draft')}
                      </Btn>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Preview + editable parameters */}
        <aside className="flex min-h-0 flex-col overflow-hidden rounded-[0.55rem] border border-line bg-[#020b18]">
          {preview && (
            <>
              <div className="flex items-center justify-between border-b border-line bg-panel px-[0.8rem] py-[0.55rem]">
                <div className="flex items-center gap-[0.4rem]">
                  <FileCode2 className="h-[0.9rem] w-[0.9rem] text-purple" />
                  <span className="text-[0.78rem] font-semibold text-white">{t(preview.name)}</span>
                </div>
                {canEdit && (
                  <Btn variant="outline" size="xs" onClick={() => onUseTemplate(preview, currentVars(preview))}>
                    {t('Use Template')}
                  </Btn>
                )}
              </div>
              <div className="space-y-[0.35rem] border-b border-line-soft bg-panel-2/60 px-[0.8rem] py-[0.5rem] text-[0.7rem]">
                <p className="text-ink-2">{t(preview.estimatedEffects)}</p>
                <span className="inline-flex items-center gap-[0.3rem] text-green">
                  <CheckCircle2 className="h-[0.78rem] w-[0.78rem]" />
                  {t('Imported as a disabled draft — review before publishing.')}
                </span>
              </div>

              {preview.variables.length > 0 && (
                <div className="max-h-[15rem] space-y-[0.35rem] overflow-y-auto border-b border-line bg-panel/70 p-[0.7rem]">
                  <h4 className="text-[0.7rem] font-semibold uppercase text-muted">{t('Template Parameters')}</h4>
                  {preview.variables.map((v) => {
                    const val = paramEdits[preview.id]?.[v.key] ?? v.defaultValue;
                    return (
                      <label key={v.key} className="block space-y-[0.15rem]">
                        <span className="text-[0.68rem] text-ink-2">
                          <strong className="font-mono text-brand-2">{v.key}</strong> — {t(v.label)}
                        </span>
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            setParamEdits((prev) => ({
                              ...prev,
                              [preview.id]: { ...(prev[preview.id] ?? {}), [v.key]: e.target.value },
                            }))
                          }
                          className="h-[1.8rem] w-full rounded-[0.32rem] border border-line-strong bg-field px-[0.5rem] font-mono text-[0.72rem] text-white"
                        />
                      </label>
                    );
                  })}
                </div>
              )}

              <pre className="min-h-0 flex-1 overflow-auto p-[0.75rem] font-mono text-[0.72rem] leading-[1.55] text-ink">
                {preview.source}
              </pre>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
