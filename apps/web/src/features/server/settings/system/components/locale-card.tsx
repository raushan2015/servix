// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LocaleOption, LocaleSettings } from '@servix/types';
import { Globe } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

export type LocaleField = 'language' | 'lang' | 'keyboard' | 'font' | 'utf8';

function Row({ id, label, value, options, empty, disabled, busy, onApply }: { id: string; label: string; value: string; options: LocaleOption[]; empty?: string; disabled: boolean; busy: boolean; onApply: (v: string) => void }) {
  const [edit, setEdit] = useState({ base: value, value });
  const v = edit.base === value ? edit.value : value;
  return (
    <div>
      <label htmlFor={id} className="text-[0.74rem] leading-[1rem] text-white">
        {label}
      </label>
      <div className="mt-[0.2rem] flex gap-[0.4rem]">
        <select id={id} value={v} disabled={disabled} onChange={(e) => setEdit({ base: value, value: e.target.value })} className="h-[1.8rem] min-w-0 flex-1 rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.76rem] text-white">
          {empty != null && <option value="">{empty}</option>}
          {v && !options.some((o) => o.value === v) && <option value={v}>{v}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
              {o.generate ? ' (will be generated)' : ''}
            </option>
          ))}
        </select>
        <Btn size="md" className="!h-[1.8rem] w-[3.9rem]" disabled={disabled || v === value || busy} onClick={() => onApply(v)}>
          {busy ? '…' : t('Apply')}
        </Btn>
      </div>
    </div>
  );
}

/** Language, locale, keyboard layout, console font and UTF-8. New logins pick changes up. */
export function LocaleCard({ l, canManage, busy, onApply }: { l?: LocaleSettings; canManage: boolean; busy: LocaleField | null; onApply: (f: LocaleField, v: string | boolean) => void }) {
  const off = !canManage || !l;
  const lang = l?.language.split(':')[0] ?? '';
  return (
    <Panel icon={Globe} title={t('Locale & Language')} tight>
      <div className="mx-[0.8rem] mt-[0.4rem] mb-[0.5rem] flex min-h-0 flex-1 flex-col gap-[0.35rem]">
        <Row id="sys-language" label={t('System Language')} value={lang || (l?.lang.split('.')[0] ?? '')} options={l?.languages ?? []} disabled={off} busy={busy === 'language'} onApply={(v) => onApply('language', v)} />
        <Row id="sys-locale" label={t('Locale')} value={l?.lang ?? ''} options={l?.locales ?? []} disabled={off} busy={busy === 'lang'} onApply={(v) => onApply('lang', v)} />
        <Row id="sys-keyboard" label={t('Keyboard Layout')} value={l?.keyboard ?? ''} options={l?.keyboards ?? []} empty={l?.keyboard ? undefined : t('Not set')} disabled={off || !l?.keyboards.length} busy={busy === 'keyboard'} onApply={(v) => onApply('keyboard', v)} />
        <Row id="sys-font" label={t('Console Font')} value={l?.font ?? ''} options={l?.fonts ?? []} empty={t('Default')} disabled={off || !l?.fonts.length} busy={busy === 'font'} onApply={(v) => onApply('font', v)} />
        <div className="mt-auto flex items-center gap-[0.8rem] pt-[0.3rem]">
          <span className="relative h-[1.1rem] w-[2rem] shrink-0 rounded-full border border-line-strong bg-field" aria-hidden>
            <span className="absolute top-[0.12rem] left-[0.15rem] h-[0.8rem] w-[0.8rem] rounded-full bg-ink-2" />
          </span>
          <span className="min-w-0 flex-1 leading-[1rem]">
            <span className="block text-[0.76rem] text-white">{t('Use UTF-8 encoding')}</span>
            <span className="block text-[0.66rem] text-ink-2">{t('Recommended for modern systems')}</span>
          </span>
          <Toggle checked={!!l?.utf8} disabled={off || busy === 'utf8'} onChange={(v) => onApply('utf8', v)} label={t('Use UTF-8 encoding')} />
        </div>
      </div>
    </Panel>
  );
}
