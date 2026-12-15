// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmCreateOptions } from '@servix/types';
import { t } from '@/lib/i18n';
import type { MoreOptions } from './more-options';

/** USB devices of the server handed to the VM, and the keyboards and mice it takes over. */
export function UsbOptions({
  m,
  set,
  devices,
  inputs,
  error,
  inputsError,
}: {
  m: MoreOptions;
  set: (patch: Partial<MoreOptions>) => void;
  devices: VmCreateOptions['usb'];
  inputs: VmCreateOptions['inputs'];
  error?: string;
  inputsError?: string;
}) {
  const pick = (id: string, on: boolean) => {
    const { [id]: _was, ...rest } = m.usb;
    set({ usb: on ? { ...rest, [id]: { optional: false, boot: '' } } : rest });
  };
  const change = (id: string, patch: Partial<MoreOptions['usb'][string]>) =>
    set({ usb: { ...m.usb, [id]: { ...m.usb[id]!, ...patch } } });
  const takeOver = (path: string, on: boolean) => set({ inputs: on ? [...m.inputs, path] : m.inputs.filter((p) => p !== path) });
  const keyboards = [...inputs, ...m.inputs.filter((p) => !inputs.some((i) => i.path === p)).map((path) => ({ path, name: path.split('/').pop()!, kind: 'keyboard' as const }))];
  const evdev = (
    <div className="sm:col-span-2">
      <p className="mb-[0.3rem] text-[0.8rem] text-ink-2">{t('Keyboards and mice of this server')}</p>
      {keyboards.length ? (
        <ul className="grid grid-cols-1 gap-y-[0.15rem]">
          {keyboards.map((i) => (
            <li key={i.path}>
              <label className="flex min-h-[1.75rem] cursor-pointer flex-nowrap items-center gap-[0.5rem] text-[0.8rem] text-ink">
                <input type="checkbox" className="shrink-0" checked={m.inputs.includes(i.path)} onChange={(e) => takeOver(i.path, e.target.checked)} />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {i.name} <span className="text-ink-2">({i.kind === 'keyboard' ? t('keyboard') : t('mouse')})</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[0.76rem] text-muted">{t('No keyboard or mouse is plugged into this server.')}</p>
      )}
      <span className={`mt-[0.3rem] block text-[0.72rem] ${inputsError ? 'text-red' : 'text-muted'}`}>
        {inputsError ?? t('For a VM with a graphics card of this server: it takes the keyboard and mouse over while it runs. Both Ctrl keys together hand them back.')}
      </span>
    </div>
  );
  // A device the VM has that is not plugged in now stays in the list, so it can be taken out.
  const shown = [...devices, ...Object.keys(m.usb).filter((id) => !devices.some((d) => d.id === id)).map((id) => ({ id, name: t('Not plugged in') }))];
  if (!shown.length)
    return (
      <>
        <p className="text-[0.78rem] text-muted sm:col-span-2">
          {t('No USB devices are plugged into this server.')}
        </p>
        {evdev}
      </>
    );
  return (
    <>
    <div className="sm:col-span-2">
      <table className="w-full text-left text-[0.8rem] text-ink">
        <thead className="text-[0.74rem] text-ink-2">
          <tr>
            <th className="w-[4.2rem] pb-[0.3rem] font-normal">{t('Select')}</th>
            <th className="w-[4.6rem] pb-[0.3rem] font-normal">{t('Optional')}</th>
            {m.usbBoot && <th className="w-[5.5rem] pb-[0.3rem] font-normal">{t('Boot order')}</th>}
            <th className="pb-[0.3rem] font-normal">{t('Device')}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((d) => (
            <tr key={d.id} className="border-t border-line">
              <td className="py-[0.35rem]">
                <input
                  type="checkbox"
                  aria-label={t('Give {name} to the VM', { name: d.name })}
                  checked={d.id in m.usb}
                  onChange={(e) => pick(d.id, e.target.checked)}
                />
              </td>
              <td className="py-[0.35rem]">
                <input
                  type="checkbox"
                  aria-label={t('The VM also starts without {name}', { name: d.name })}
                  checked={m.usb[d.id]?.optional === true}
                  disabled={!(d.id in m.usb)}
                  onChange={(e) => change(d.id, { optional: e.target.checked })}
                />
              </td>
              {m.usbBoot && (
                <td className="py-[0.35rem] pr-[0.6rem]">
                  <input
                    type="number"
                    min={1}
                    max={20}
                    aria-label={t('Boot order of {device}', { device: d.name })}
                    value={m.usb[d.id]?.boot ?? ''}
                    disabled={!(d.id in m.usb)}
                    onChange={(e) => change(d.id, { boot: e.target.value })}
                    className="h-[1.8rem] w-[4rem] rounded-[0.3rem] border border-line-strong bg-field px-[0.5rem] text-[0.8rem] text-ink outline-none focus:border-brand disabled:opacity-40"
                  />
                </td>
              )}
              <td className="py-[0.35rem] [overflow-wrap:anywhere]">
                {d.name} <span className="text-ink-2">({d.id})</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <span className={`mt-[0.3rem] block text-[0.72rem] ${error ? 'text-red' : 'text-muted'}`}>
        {error ??
          (m.usbBoot
            ? t('A selected device leaves this server while the VM runs. A device with a boot order is tried before disk, CD drive and network.')
            : t('A selected device leaves this server while the VM runs. Optional: the VM also starts when the device is not plugged in.'))}
      </span>
    </div>
    {evdev}
    </>
  );
}
