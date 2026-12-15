// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { CRON_FIELDS, CRON_MACROS, CRON_PRESETS, describeCron, describeCronField, isValidCron, type CronFieldKey } from '@servix/validation';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { Panel } from '@/features/server/settings/components/panel';
import { VisualScheduleEditor } from './visual-schedule-editor';
import { t as tr } from '@/lib/i18n';

const LABEL: Record<CronFieldKey, string> = { get minute() { return tr('Minute'); }, get hour() { return tr('Hour'); }, get day() { return tr('Day'); }, get month() { return tr('Month'); }, get weekday() { return tr('Day of Week'); } };

/** Cron expression (with presets and one box per field) or the visual editor. */
export function ScheduleConfigCard({ expr, disabled, onChange }: { expr: string; disabled: boolean; onChange: (e: string) => void }) {
  const [tab, setTab] = useState<'cron' | 'visual'>('cron');
  const valid = isValidCron(expr);
  const fields = (CRON_MACROS[expr.trim()] ?? expr.trim()).split(/\s+/);
  const macro = expr.trim().startsWith('@');
  const setField = (i: number, v: string) => {
    const next = [...Array(5)].map((_, k) => fields[k] ?? '*');
    next[i] = v.replace(/\s+/g, '') || '*';
    onChange(next.join(' '));
  };
  return (
    <Panel icon={FileText} title={tr('Schedule Configuration')} subtitle={tr('Set when this job should run using cron syntax or a visual editor.')} className="min-h-0">
      <div role="tablist" className="mx-[0.7rem] mt-[0.45rem] grid h-[1.95rem] shrink-0 grid-cols-2 overflow-hidden rounded-[0.35rem] border border-line-strong text-[0.78rem]">
        {(['cron', 'visual'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={tab === t ? 'bg-brand-deep text-white' : 'bg-[#071d39] text-ink hover:text-white'}>
            {t === 'cron' ? tr('Cron Expression') : tr('Visual Editor')}
          </button>
        ))}
      </div>
      <div className="mx-[0.7rem] mb-[0.5rem] min-h-0 flex-1">
        {tab === 'cron' ? (
          <>
            <div className="mt-[0.5rem] flex gap-[0.6rem]">
              <input value={expr} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label={tr('Cron expression')} aria-invalid={!valid} title={describeCron(expr)} className={`h-[2rem] min-w-0 flex-1 rounded-[0.35rem] border bg-[#071528] px-[0.6rem] font-mono text-[0.8rem] text-white ${valid ? 'border-line-strong' : 'border-red'}`} />
              <select aria-label={tr('Preset schedules')} disabled={disabled} value="" onChange={(e) => e.target.value && onChange(e.target.value)} className="h-[2rem] w-[9.2rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.78rem] text-white">
                <option value="">{tr('Preset Schedules')}</option>
                {CRON_PRESETS.map((p) => (
                  <option key={p.expr} value={p.expr}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-[0.45rem] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-[0.35rem] text-center text-[0.74rem] text-ink">
              {CRON_FIELDS.map((k, i) => (
                <div key={k} className="min-w-0">
                  <span className="block truncate">{LABEL[k]}</span>
                  <input value={macro && !CRON_MACROS[expr.trim()] ? '' : (fields[i] ?? '*')} disabled={disabled || (macro && !CRON_MACROS[expr.trim()])} onChange={(e) => setField(i, e.target.value)} aria-label={LABEL[k]} className="mt-[0.25rem] h-[1.9rem] w-full rounded-[0.3rem] border border-line-strong bg-[#071528] text-center font-mono text-[0.78rem] text-[#4aa8ff]" />
                  <span className="mt-[0.2rem] block truncate text-[0.64rem] text-ink-2" title={valid ? describeCronField(k, fields[i] ?? '*') : undefined}>
                    {valid && !(macro && !CRON_MACROS[expr.trim()]) ? describeCronField(k, fields[i] ?? '*') : ''}
                  </span>
                </div>
              ))}
            </div>
            <p className={`mt-[0.2rem] truncate text-[0.68rem] ${valid ? 'text-ink-2' : 'text-red'}`}>{describeCron(expr)}</p>
          </>
        ) : (
          <VisualScheduleEditor expr={expr} disabled={disabled} onChange={onChange} />
        )}
      </div>
    </Panel>
  );
}
