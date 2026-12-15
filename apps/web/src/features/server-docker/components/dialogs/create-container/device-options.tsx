// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DockerCreateOptions } from '@servix/types';
import { Field, SelectInput, TextArea } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import type { ContainerExtrasForm } from './container-extras';

/** A graphics card and devices of the server for the container. */
export function DeviceOptions({ x, set, host, errors }: { x: ContainerExtrasForm; set: (patch: Partial<ContainerExtrasForm>) => void; host: DockerCreateOptions | undefined; errors: Record<string, string> }) {
  const nvidia = host?.nvidia;
  const drivers = [...new Set((host?.dri ?? []).map((d) => d.driver).filter(Boolean))].join(', ');
  const pick = (path: string, on: boolean) => set({ devices: on ? [...x.devices, path] : x.devices.filter((d) => d !== path) });
  return (
    <>
      <div className="sm:col-span-2">
        <Field
          label={t('Graphics card')}
          error={errors.gpu ?? errors.nvidiaIds}
          hint={
            nvidia?.cards.length && !nvidia.runtime
              ? t('This server has an NVIDIA card, but NVIDIA’s container toolkit is not set up in Docker: install nvidia-container-toolkit to give the card to containers.')
              : t('For video transcoding and AI programs. The image must bring the programs that use it.')
          }
        >
          <SelectInput value={x.gpu} onChange={(e) => set({ gpu: e.target.value })}>
            <option value="">{t('None')}</option>
            {!!host?.dri.length && <option value="dri">{drivers ? t('This server’s graphics — /dev/dri ({drivers})', { drivers }) : t('This server’s graphics — /dev/dri')}</option>}
            {nvidia?.runtime && <option value="nvidia">{t('NVIDIA — every card')}</option>}
            {nvidia?.runtime &&
              nvidia.cards.map((c) => (
                <option key={c.index} value={`nvidia:${c.index}`}>
                  {t('NVIDIA {index} — {name}', { index: c.index, name: c.name })}
                </option>
              ))}
            {/* A card the container already has stays chosen on a server that no longer offers it. */}
            {x.gpu && !['dri', 'nvidia'].includes(x.gpu) && !nvidia?.cards.some((c) => `nvidia:${c.index}` === x.gpu) && <option value={x.gpu}>{x.gpu}</option>}
          </SelectInput>
        </Field>
      </div>
      {!!host?.devices.length && (
        <div className="sm:col-span-2">
          <p className="mb-[0.3rem] text-[0.8rem] text-ink">{t('Devices of this server')}</p>
          <ul className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.15rem] sm:grid-cols-2">
            {host.devices.map((d) => (
              <li key={d.path}>
                <label aria-label={d.path} className="flex min-h-[1.75rem] cursor-pointer items-center gap-[0.5rem] text-[0.8rem] text-ink">
                  <input type="checkbox" checked={x.devices.includes(d.path)} onChange={(e) => pick(d.path, e.target.checked)} />
                  <span className="min-w-0">
                    <span className="break-all font-mono text-[0.76rem] text-white">{d.path}</span> <span className="text-[0.74rem] text-ink-2">{t(d.label)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="sm:col-span-2">
        <Field label={t('Other devices (one per line)')} error={errors.devices} hint={t('/dev/ttyUSB0 — or /dev/ttyUSB0:/dev/ttyZigbee to give it another name inside, and :r to let the container only read it')}>
          <TextArea rows={2} value={x.otherDevices} onChange={(e) => set({ otherDevices: e.target.value })} placeholder="/dev/ttyUSB0" className="min-h-[3.2rem] font-mono" />
        </Field>
      </div>
    </>
  );
}
