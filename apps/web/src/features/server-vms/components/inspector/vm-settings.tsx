// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmDetail, VmIso } from '@servix/types';
import { Button } from '@servix/ui';
import { Settings2 } from 'lucide-react';
import { VmBootOrder } from './vm-boot-order';
import { VmDisks } from './vm-disks';
import { VmNetworkCards } from './vm-network-cards';
import { t } from '@/lib/i18n';

/** Edit VM (every setting, as in Create VM); the disks, CD drive, network cards and start order changed right here — on a running VM too —, and the delete button. */
export function VmSettings({
  vm,
  isos,
  onEdit,
  onDelete,
}: {
  vm: VmDetail;
  isos: VmIso[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const on = vm.state === 'running' || vm.state === 'paused';
  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-[0.7rem] overflow-y-auto pr-[0.2rem]">
      <div className="flex flex-nowrap items-center gap-[0.7rem] rounded-[0.45rem] border border-line bg-panel-2/60 p-[0.6rem]">
        <Settings2 className="h-[1rem] w-[1rem] shrink-0 text-brand-2" />
        <p className="min-w-0 flex-1 text-[0.74rem] text-ink-2">
          {t('Processor, memory, machine, graphics and every device, as when the VM was created.')}
        </p>
        <Button type="button" variant="solid" onClick={onEdit} className="h-[2rem] shrink-0 px-[0.9rem]">
          {t('Edit VM…')}
        </Button>
      </div>
      <VmDisks vm={vm} isos={isos} />
      <VmNetworkCards vm={vm} />
      <VmBootOrder vm={vm} />
      <div className="mt-auto flex gap-[0.6rem]">
        <Button
          type="button"
          onClick={onDelete}
          disabled={on}
          className="h-[2.2rem] px-[1rem] text-red"
          title={on ? t('Shut the VM down first') : undefined}
        >
          {t('Delete VM')}
        </Button>
      </div>
    </div>
  );
}
