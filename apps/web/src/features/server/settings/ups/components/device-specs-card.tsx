// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { UpsDeviceSpecs } from '@servix/types';
import { t } from '@/lib/i18n';

export function DeviceSpecsCard({ specs }: { specs: UpsDeviceSpecs }) {
  const fields = [
    { label: t('Manufacturer'), value: specs.manufacturer },
    { label: t('Model'), value: specs.model },
    { label: t('Serial Number'), value: specs.serialNumber },
    { label: t('Firmware'), value: specs.firmware },
    { label: t('Topology'), value: specs.topology },
    { label: t('Rated Capacity'), value: specs.ratedCapacity },
    { label: t('Connection'), value: specs.connection },
    { label: t('Driver'), value: specs.driver },
    { label: t('Location'), value: specs.location },
    { label: t('Last Seen'), value: specs.lastSeen },
  ];

  return (
    <div className="flex flex-col rounded-lg border border-line bg-surface-1 p-4 shadow-sm">
      {/* Specifications Key-Value List */}
      <div className="mt-4 divide-y divide-line/40 text-[0.74rem]">
        {fields.map((f) => (
          <div key={f.label} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <span className="text-ink-3">{f.label}</span>
            <span className="break-all font-medium text-ink">{f.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
