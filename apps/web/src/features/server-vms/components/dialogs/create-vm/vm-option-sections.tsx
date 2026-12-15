// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePool, VmCreateOptions, VmIso, VmNicSource, VmOsFamily } from '@servix/types';
import { OptionsSection } from '@/components/form/options-section';
import { t } from '@/lib/i18n';
import type { VmVolume } from '../../../api/queries';
import { CpuOptions } from './cpu-options';
import { DiskOptions } from './disk-options';
import { DisplayOptions } from './display-options';
import { GpuOptions } from './gpu-options';
import { LookOptions } from './look-options';
import { MachineOptions } from './machine-options';
import { SECTION_FIELDS, type MoreOptions } from './more-options';
import { NetworkOptions } from './network-options';
import { PciOptions } from './pci-options';
import { ShareOptions } from './share-options';
import { UsbOptions } from './usb-options';

/**
 * The closed sections under the main fields — the same in Create VM and Edit VM: icon, processor,
 * machine, disks, graphics and sound, network cards, shared folders, PCI devices, USB devices.
 */
export function VmOptionSections({
  m,
  set,
  host,
  errors,
  memoryMb,
  vcpus,
  family,
  pools,
  isos,
  volumes,
  sources,
}: {
  m: MoreOptions;
  set: (patch: Partial<MoreOptions>) => void;
  host: VmCreateOptions | undefined;
  errors: Record<string, string>;
  memoryMb: string;
  vcpus: number;
  /** The icon the template's system would have. */
  family: VmOsFamily | undefined;
  pools: StoragePool[];
  isos: VmIso[];
  volumes: VmVolume[];
  sources: VmNicSource[];
}) {
  const failed = (section: keyof typeof SECTION_FIELDS) => SECTION_FIELDS[section].some((k) => errors[k]);
  const count = (n: number, one: string, many: string) => (n ? (n === 1 ? one : many) : undefined);
  const gpus = m.gpus.length;
  const passed = m.pciDevices.length;
  return (
    <>
      <OptionsSection title={t('Icon and web interface')} summary={m.webUi || undefined} error={failed('look')}>
        <LookOptions m={m} set={set} family={family} errors={errors} />
      </OptionsSection>
      <OptionsSection
        title={t('Processor and memory')}
        summary={m.pinnedCpus.length ? t('{count} cores pinned', { count: m.pinnedCpus.length }) : m.topology ? `${m.sockets} × ${m.cores} × ${m.threads}` : undefined}
        error={failed('cpu')}
      >
        <CpuOptions m={m} set={set} cores={host?.cores ?? []} memoryMb={memoryMb} vcpus={vcpus} errors={errors} />
      </OptionsSection>
      <OptionsSection title={t('Machine and start')} summary={[m.machine && m.machine.toUpperCase(), m.firmware && m.firmware !== 'bios' ? 'UEFI' : m.firmware && 'SeaBIOS'].filter(Boolean).join(', ') || undefined} error={failed('machine')}>
        <MachineOptions m={m} set={set} host={host} errors={errors} />
      </OptionsSection>
      <OptionsSection
        title={t('Disks and CD drives')}
        summary={[count(m.extraDisks.length, t('1 more disk'), t('{count} more disks', { count: m.extraDisks.length })), m.driversIsoPath ? m.driversIsoPath.split('/').pop() : ''].filter(Boolean).join(', ') || undefined}
        error={failed('disks')}
      >
        <DiskOptions m={m} set={set} host={host} pools={pools} isos={isos} volumes={volumes} errors={errors} />
      </OptionsSection>
      <OptionsSection title={t('Graphics, console and sound')} summary={count(gpus, t('1 graphics card'), t('{count} graphics cards', { count: gpus }))} error={failed('display')}>
        <GpuOptions m={m} set={set} host={host} errors={errors} />
        <DisplayOptions m={m} set={set} host={host} errors={errors} />
      </OptionsSection>
      <OptionsSection title={t('Network cards')} summary={m.extraNics.length ? t('{count} network cards', { count: m.extraNics.length + 1 }) : m.mac || undefined} error={failed('network')}>
        <NetworkOptions m={m} set={set} sources={sources} errors={errors} />
      </OptionsSection>
      <OptionsSection title={t('Shared folders')} summary={m.shares.map((s) => s.path).filter(Boolean).join(', ') || undefined} error={failed('share')}>
        <ShareOptions m={m} set={set} virtiofs={host?.virtiofs} error={errors.shares} />
      </OptionsSection>
      <OptionsSection title={t('Other PCI devices')} summary={count(passed, t('1 device'), t('{count} devices', { count: passed }))} error={failed('pci')}>
        <PciOptions m={m} set={set} host={host} error={errors.pciDevices} />
      </OptionsSection>
      <OptionsSection
        title={t('USB devices, keyboards and mice')}
        summary={count(Object.keys(m.usb).length + m.inputs.length, t('{count} selected', { count: 1 }), t('{count} selected', { count: Object.keys(m.usb).length + m.inputs.length }))}
        error={failed('usb')}
      >
        <UsbOptions m={m} set={set} devices={host?.usb ?? []} inputs={host?.inputs ?? []} error={errors.usbDevices} inputsError={errors.inputs} />
      </OptionsSection>
    </>
  );
}
