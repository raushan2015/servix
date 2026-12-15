// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmCreateOptions, VmHostPci } from '@servix/types';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { t } from '@/lib/i18n';
import { AddRowButton } from './add-row-button';
import { ItemRow } from './item-row';
import type { MoreOptions } from './more-options';

const named = (list: VmHostPci[], address: string) => list.find((d) => d.address === address)?.name ?? t('Not on this server any more');

/** Graphics cards and sound cards of the server, handed to the VM whole. */
export function GpuOptions({
  m,
  set,
  host,
  errors,
}: {
  m: MoreOptions;
  set: (patch: Partial<MoreOptions>) => void;
  host: VmCreateOptions | undefined;
  errors: Record<string, string>;
}) {
  const gpus = host?.gpus ?? [];
  const audio = host?.audio ?? [];
  const noPassthrough = !!host && !host.passthrough;
  const change = (i: number, patch: Partial<MoreOptions['gpus'][number]>) => set({ gpus: m.gpus.map((g, j) => (j === i ? { ...g, ...patch } : g)) });
  // A sound output that goes along with its graphics card is not offered on its own.
  const along = new Set(m.gpus.filter((g) => g.multifunction).flatMap((g) => gpus.find((x) => x.address === g.address)?.functions ?? []));
  const freeGpu = gpus.find((g) => !g.inUse && !m.gpus.some((x) => x.address === g.address));
  return (
    <>
      <p className={`text-[0.74rem] sm:col-span-2 ${errors.gpus ? 'text-red' : 'text-muted'}`}>
        {errors.gpus ??
          (noPassthrough
            ? t('Giving a card of this server to a VM needs IOMMU (VT-d / AMD-Vi) switched on.')
            : t('A card of this server is taken away from the server while the VM runs. The VNC screen stays as well.'))}
      </p>
      {m.gpus.map((g, i) => {
        const card = gpus.find((x) => x.address === g.address);
        return (
          <ItemRow key={i} title={t('Graphics card {n}', { n: i + 1 })} removeLabel={t('Remove this graphics card')} onRemove={() => set({ gpus: m.gpus.filter((_, j) => j !== i) })}>
            <div className="sm:col-span-2">
              <Field label={t('Card')}>
                <SelectInput value={g.address} onChange={(e) => change(i, { address: e.target.value, multifunction: false })}>
                  {!card && <option value={g.address}>{named(gpus, g.address)} ({g.address})</option>}
                  {gpus.map((x) => (
                    <option key={x.address} value={x.address} disabled={x.address !== g.address && (x.inUse || m.gpus.some((y) => y.address === x.address))}>
                      {x.name} ({x.address}){x.group != null ? ` — ${t('IOMMU group {n}', { n: x.group })}` : ''}
                      {x.inUse ? ` — ${t('this server runs on it')}` : ''}
                    </option>
                  ))}
                </SelectInput>
              </Field>
            </div>
            <Field label={t('Graphics ROM BIOS')} hint={t('Optional: a copy of the card’s own firmware, for a card that shows nothing in the VM without it (often NVIDIA).')}>
              <TextInput value={g.rom} placeholder="/mnt/user/vbios/card.rom" onChange={(e) => change(i, { rom: e.target.value })} />
            </Field>
            <Field label={t('Multifunction')} hint={card && !card.functions.length ? t('This card has no other function to bring along.') : t('On: the sound output of the graphics card goes to the VM with it, as one card.')}>
              <span className="flex h-[2.35rem] items-center">
                <Toggle label={t('Multifunction')} checked={g.multifunction} disabled={!card?.functions.length} onChange={(v) => change(i, { multifunction: v })} />
              </span>
            </Field>
          </ItemRow>
        );
      })}
      <AddRowButton
        label={gpus.length ? t('Add a graphics card') : t('No graphics card of this server can be given to a VM')}
        disabled={!freeGpu || noPassthrough || m.gpus.length >= 4}
        onClick={() => freeGpu && set({ gpus: [...m.gpus, { address: freeGpu.address, rom: '', multifunction: freeGpu.functions.length > 0 }] })}
      />
      <div className="sm:col-span-2">
        <p className="mb-[0.3rem] text-[0.8rem] text-ink-2">{t('Sound cards of this server')}</p>
        {audio.length || m.sounds.length ? (
          <ul className="grid grid-cols-1 gap-y-[0.15rem]">
            {[...audio.map((a) => a.address), ...m.sounds.filter((s) => !audio.some((a) => a.address === s))].map((address) => (
              <li key={address}>
                <label className="flex min-h-[1.75rem] cursor-pointer flex-nowrap items-center gap-[0.5rem] text-[0.8rem] text-ink">
                  <input
                    type="checkbox"
                    className="shrink-0"
                    disabled={along.has(address) || ((noPassthrough || !!audio.find((a) => a.address === address)?.inUse) && !m.sounds.includes(address))}
                    checked={along.has(address) || m.sounds.includes(address)}
                    onChange={(e) => set({ sounds: e.target.checked ? [...m.sounds, address] : m.sounds.filter((s) => s !== address) })}
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {named(audio, address)} <span className="text-ink-2">({address}{along.has(address) ? `, ${t('with its graphics card')}` : ''})</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.76rem] text-muted">{t('This server has no sound card to give.')}</p>
        )}
        {errors.sounds && <span className="mt-[0.3rem] block text-[0.72rem] text-red">{errors.sounds}</span>}
      </div>
    </>
  );
}
