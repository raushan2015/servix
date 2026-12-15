// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmCreateOptions, VmHostPci } from '@servix/types';
import { t, tk } from '@/lib/i18n';
import type { MoreOptions } from './more-options';

const KINDS: Record<VmHostPci['kind'], string> = {
  network: tk('Network'),
  storage: tk('Storage'),
  usb: tk('USB controller'),
  gpu: tk('Graphics'),
  audio: tk('Sound'),
  other: tk('Other'),
};

/** Any other PCI device of the server (a network card, an NVMe drive or a USB controller), handed to the VM whole. */
export function PciOptions({ m, set, host, error }: { m: MoreOptions; set: (patch: Partial<MoreOptions>) => void; host: VmCreateOptions | undefined; error?: string }) {
  const devices = host?.pci ?? [];
  const off = !!host && !host.passthrough;
  // A device the VM has that this server no longer offers can still be taken out.
  const gone = m.pciDevices.filter((a) => !devices.some((d) => d.address === a));
  const pick = (address: string, on: boolean) => set({ pciDevices: on ? [...m.pciDevices, address] : m.pciDevices.filter((a) => a !== address) });
  return (
    <div className="sm:col-span-2">
      {devices.length || gone.length ? (
        <ul className="grid grid-cols-1 gap-y-[0.15rem]">
          {[...devices, ...gone.map((address) => ({ address, name: t('Not on this server any more'), kind: 'other' as const, group: null, functions: [], inUse: false }))].map((d) => (
            <li key={d.address}>
              <label className="flex min-h-[1.75rem] cursor-pointer flex-nowrap items-center gap-[0.5rem] text-[0.8rem] text-ink">
                <input type="checkbox" className="shrink-0" disabled={(off || d.inUse) && !m.pciDevices.includes(d.address)} checked={m.pciDevices.includes(d.address)} onChange={(e) => pick(d.address, e.target.checked)} />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {d.name}{' '}
                  <span className="text-ink-2">
                    ({t(KINDS[d.kind])}, {d.address}
                    {d.group != null ? `, ${t('IOMMU group {n}', { n: d.group })}` : ''})
                  </span>
                  {d.inUse && <span className="text-amber"> — {t('this server runs on it')}</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[0.76rem] text-muted">{t('This server has no other PCI device to give.')}</p>
      )}
      <span className={`mt-[0.3rem] block text-[0.72rem] ${error ? 'text-red' : 'text-muted'}`}>
        {error ??
          (off
            ? t('Giving a card of this server to a VM needs IOMMU (VT-d / AMD-Vi) switched on.')
            : t('A chosen device leaves this server while the VM runs — never give away the network card or the disk controller the server itself uses. Every device of one IOMMU group goes to the VM together.'))}
      </span>
    </div>
  );
}
