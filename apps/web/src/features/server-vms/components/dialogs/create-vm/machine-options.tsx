// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmCreateOptions } from '@servix/types';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import type { MoreOptions } from './more-options';

/** Machine type, firmware, USB controller and what the VM starts from first. */
export function MachineOptions({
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
  return (
    <>
      <Field label={t('Machine')} error={errors.machine}>
        <SelectInput
          value={m.machine}
          onChange={(e) => set({ machine: e.target.value as MoreOptions['machine'] })}
        >
          <option value="">{t('Automatic')}</option>
          <option value="q35">Q35</option>
          <option value="i440fx">{t('i440fx (older systems)')}</option>
        </SelectInput>
      </Field>
      <Field
        label={t('BIOS')}
        error={errors.firmware}
        hint={
          host && !host.uefi
            ? t('UEFI needs the ovmf package on this server.')
            : t('Automatic: what the system being installed needs (UEFI with TPM for Windows 11, SeaBIOS for most others).')
        }
      >
        <SelectInput
          value={m.firmware}
          onChange={(e) => set({ firmware: e.target.value as MoreOptions['firmware'] })}
          invalid={!!errors.firmware}
        >
          <option value="">{t('Automatic')}</option>
          <option value="bios">SeaBIOS</option>
          <option value="uefi" disabled={host && !host.uefi}>
            {t('OVMF (UEFI)')}
          </option>
          <option value="uefi-tpm" disabled={host && (!host.uefi || !host.tpm)}>
            {t('OVMF (UEFI) with TPM 2.0')}
          </option>
        </SelectInput>
      </Field>
      <Field label={t('USB controller')} error={errors.usbController}>
        <SelectInput
          value={m.usbController}
          onChange={(e) => set({ usbController: e.target.value as MoreOptions['usbController'] })}
        >
          <option value="">{t('Automatic')}</option>
          <option value="ehci">2.0 (EHCI)</option>
          <option value="xhci-nec">3.0 (nec XHCI)</option>
          <option value="xhci-qemu">3.0 (qemu XHCI)</option>
        </SelectInput>
      </Field>
      <Field label={t('Hyper-V')} error={errors.hyperv} hint={t('Helpers that make Windows run faster in a VM. Automatic: on for Windows.')}>
        <SelectInput value={m.hyperv} onChange={(e) => set({ hyperv: e.target.value as MoreOptions['hyperv'] })}>
          <option value="">{t('Automatic')}</option>
          <option value="on">{t('On')}</option>
          <option value="off">{t('Off')}</option>
        </SelectInput>
      </Field>
      <Field label={t('Clock')} error={errors.clock} hint={t('Automatic: local time for Windows, UTC for other systems.')}>
        <SelectInput value={m.clock} onChange={(e) => set({ clock: e.target.value as MoreOptions['clock'] })}>
          <option value="">{t('Automatic')}</option>
          <option value="utc">UTC</option>
          <option value="localtime">{t('Local time')}</option>
        </SelectInput>
      </Field>
      <Field label={t('Memory balloon')} error={errors.balloon} hint={t('Lets this server take back memory the VM does not use. Automatic: off for a VM with a graphics card of this server.')}>
        <SelectInput value={m.balloon} onChange={(e) => set({ balloon: e.target.value as MoreOptions['balloon'] })}>
          <option value="">{t('Automatic')}</option>
          <option value="on">{t('On')}</option>
          <option value="off">{t('Off')}</option>
        </SelectInput>
      </Field>
      <Field
        label={t('Enable USB boot')}
        hint={t('Yes: each USB device given to the VM can take a place in the start order, ahead of the ones below.')}
      >
        <SelectInput
          value={m.usbBoot ? 'yes' : 'no'}
          onChange={(e) => set({ usbBoot: e.target.value === 'yes' })}
        >
          <option value="no">{t('No')}</option>
          <option value="yes">{t('Yes')}</option>
        </SelectInput>
      </Field>
      <div className="sm:col-span-2">
        <span className="mb-[0.35rem] block text-[0.8rem] text-ink-2">{t('Boot order')}</span>
        <div className="grid grid-cols-3 gap-x-[0.8rem] sm:gap-x-[1rem]">
          {(
            [
              ['bootHd', t('Disk')],
              ['bootCdrom', t('CD drive')],
              ['bootNetwork', t('Network')],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="block">
              <span className="mb-[0.25rem] block text-[0.74rem] text-ink">{label}</span>
              <TextInput
                type="number"
                min={1}
                max={20}
                aria-label={t('Boot order of {device}', { device: label })}
                value={m[key]}
                onChange={(e) => set({ [key]: e.target.value })}
                invalid={!!errors.bootOrder}
              />
            </label>
          ))}
        </div>
        <span className={`mt-[0.3rem] block text-[0.72rem] ${errors.bootOrder ? 'text-red' : 'text-muted'}`}>
          {errors.bootOrder ??
            t('1 is tried first. An empty box: the VM never starts from that device. Change it later under Start order.')}
        </span>
      </div>
    </>
  );
}
