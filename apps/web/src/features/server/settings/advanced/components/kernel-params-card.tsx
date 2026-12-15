// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { KernelParam } from '@servix/types';
import { X } from 'lucide-react';
import { SelectInput, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { Panel } from '../../components/panel';
import type { ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';
import { t } from '@/lib/i18n';

/** One group of kernel parameters: the live value in an editable control, with what is persisted. */
export function KernelParamsCard({ title, subtitle, icon, params, draft, canManage, onChange, onForget }: { title: string; subtitle: string; icon: ComponentType<LucideProps>; params: KernelParam[]; draft: Record<string, string>; canManage: boolean; onChange: (key: string, value: string) => void; onForget: (key: string) => void }) {
  if (!params.length) return null;
  return (
    <Panel title={title} subtitle={subtitle} icon={icon} tight>
      <div className="flex flex-col divide-y divide-line px-[0.8rem] pb-[0.5rem]">
        {params.map((p) => {
          const missing = p.value == null;
          const value = draft[p.key] ?? p.value ?? '';
          const changed = draft[p.key] != null && draft[p.key] !== p.value;
          const off = !canManage || missing;
          return (
            <div key={p.key} className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_11rem] items-center gap-[0.8rem] py-[0.5rem]">
              <div className="min-w-0">
                <p className="flex items-center gap-[0.4rem] text-[0.8rem] font-medium text-white">
                  <span className="truncate">{p.label}</span>
                  {changed && <span className="shrink-0 rounded-full bg-amber/15 px-[0.4rem] text-[0.62rem] text-amber">{t('unsaved')}</span>}
                  {p.persisted != null && !changed && (
                    <span className="flex shrink-0 items-center gap-[0.15rem] rounded-full bg-brand/15 pr-[0.2rem] pl-[0.4rem] text-[0.62rem] text-link" title={t('Kept across reboots as {persisted}', { persisted: p.persisted })}>
                      {t('persisted')}
                      {canManage && (
                        <button type="button" aria-label={t('Stop persisting {key}', { key: p.key })} title={t('Stop persisting (the value stays until the next reboot)')} onClick={() => onForget(p.key)} className="hover:text-white">
                          <X className="h-[0.62rem] w-[0.62rem]" />
                        </button>
                      )}
                    </span>
                  )}
                </p>
                <p className="truncate text-[0.68rem] text-ink-2" title={p.hint}>
                  <span className="font-mono">{p.key}</span> · {missing ? t('not available on this kernel') : p.hint}
                </p>
              </div>
              <div className="flex justify-end">
                {p.kind === 'bool' ? (
                  <Toggle checked={value === '1'} disabled={off} onChange={(on) => onChange(p.key, on ? '1' : '0')} label={p.label} />
                ) : p.kind === 'enum' && p.options?.length ? (
                  <SelectInput value={value} disabled={off} onChange={(e) => onChange(p.key, e.target.value)} className="!h-[1.9rem] text-[0.78rem]">
                    {!p.options.includes(value) && <option value={value}>{value}</option>}
                    {p.options.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </SelectInput>
                ) : (
                  <TextInput value={value} disabled={off} inputMode={p.kind === 'int' ? 'numeric' : undefined} onChange={(e) => onChange(p.key, e.target.value)} className="!h-[1.9rem] text-right font-mono text-[0.78rem]" aria-label={p.label} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
