// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmNicSource } from '@servix/types';
import { RefreshCw } from 'lucide-react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { t, tk } from '@/lib/i18n';
import { AddRowButton } from './add-row-button';
import { ItemRow } from './item-row';
import { randomMac, type ExtraNicForm, type MoreOptions } from './more-options';

const MODELS = [
  ['virtio', tk('virtio (fastest; Linux, and Windows with drivers)')],
  ['e1000e', tk('Intel e1000e (works in Windows without drivers)')],
  ['e1000', tk('Intel e1000 (older systems)')],
  ['rtl8139', tk('Realtek 8139 (very old systems)')],
] as const;

/** Edit VM: a card type another tool gave the VM, kept as it is unless another one is chosen. */
const other = (model: string) => (model && !MODELS.some(([v]) => v === model) ? <option value={model}>{model}</option> : null);

/** The first network card's address and model, and the VM's other network cards. */
export function NetworkOptions({
  m,
  set,
  sources,
  errors,
}: {
  m: MoreOptions;
  set: (patch: Partial<MoreOptions>) => void;
  /** Networks and bridges a card can be plugged into. */
  sources: VmNicSource[];
  errors: Record<string, string>;
}) {
  const change = (i: number, patch: Partial<ExtraNicForm>) => set({ extraNics: m.extraNics.map((n, j) => (j === i ? { ...n, ...patch } : n)) });
  const first = sources[0] ? `${sources[0].kind}:${sources[0].name}` : 'network:default';
  return (
    <>
      <Field
        label={t('Network MAC')}
        error={errors.mac}
        hint={t('Empty: a new address is made for the VM.')}
      >
        <span className="flex flex-nowrap gap-[0.5rem]">
          <TextInput
            value={m.mac}
            placeholder="52:54:00:12:34:56"
            onChange={(e) => set({ mac: e.target.value })}
            invalid={!!errors.mac}
          />
          <button
            type="button"
            aria-label={t('Make a new address')}
            title={t('Make a new address')}
            onClick={() => set({ mac: randomMac() })}
            className="flex h-[2.35rem] w-[2.35rem] shrink-0 items-center justify-center rounded-[0.4rem] border border-line-strong text-brand-2 hover:border-brand"
          >
            <RefreshCw className="h-[0.95rem] w-[0.95rem]" />
          </button>
        </span>
      </Field>
      <Field
        label={t('Network model')}
        error={errors.nicModel}
        hint={t('Automatic: a card the system being installed has a driver for (virtio for Linux).')}
      >
        <SelectInput
          value={m.nicModel}
          onChange={(e) => set({ nicModel: e.target.value as MoreOptions['nicModel'] })}
        >
          <option value="">{t('Automatic')}</option>
          {other(m.nicModel)}
          {MODELS.map(([v, l]) => (
            <option key={v} value={v}>
              {t(l)}
            </option>
          ))}
        </SelectInput>
      </Field>
      {m.extraNics.map((n, i) => (
        <ItemRow key={i} title={t('Network card {n}', { n: i + 2 })} removeLabel={t('Remove this network card')} onRemove={() => set({ extraNics: m.extraNics.filter((_, j) => j !== i) })}>
          <Field label={t('Network')}>
            <SelectInput value={n.source} onChange={(e) => change(i, { source: e.target.value })}>
              {!sources.some((s) => `${s.kind}:${s.name}` === n.source) && <option value={n.source}>{n.source.split(':').slice(1).join(':')}</option>}
              {sources.map((s) => (
                <option key={`${s.kind}:${s.name}`} value={`${s.kind}:${s.name}`}>
                  {s.name} {s.note ? `(${s.note})` : ''}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label={t('Network model')}>
            <SelectInput value={n.model} onChange={(e) => change(i, { model: e.target.value as ExtraNicForm['model'] })}>
              {other(n.model)}
              {MODELS.map(([v, l]) => (
                <option key={v} value={v}>
                  {t(l)}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label={t('Network MAC')} hint={t('Empty: a new address is made for the VM.')}>
            <TextInput value={n.mac} placeholder="52:54:00:12:34:56" onChange={(e) => change(i, { mac: e.target.value })} />
          </Field>
        </ItemRow>
      ))}
      <AddRowButton label={t('Add a network card')} disabled={m.extraNics.length >= 7} onClick={() => set({ extraNics: [...m.extraNics, { source: first, model: 'virtio', mac: '' }] })} />
      {errors.extraNics && <span className="block text-[0.72rem] text-red sm:col-span-2">{errors.extraNics}</span>}
    </>
  );
}
