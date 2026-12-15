// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePool, VmIso, VmNetwork } from '@servix/types';
import { Button } from '@servix/ui';
import { Dialog } from '@/components/form/dialog';
import { t } from '@/lib/i18n';
import { useVmConfig, useVmCreateOptions, useVmNicSources, type VmVolume } from '../../api/queries';
import { EditVmForm } from './edit-vm/edit-vm-form';

/** Edit VM: reads the VM's saved definition and what the server offers a VM, then shows the Create VM form filled with them. */
export function EditVmDialog({
  name,
  isos,
  volumes,
  pools,
  networks,
  onClose,
}: {
  name: string;
  isos: VmIso[];
  volumes: VmVolume[];
  pools: StoragePool[];
  networks: VmNetwork[];
  onClose: () => void;
}) {
  const config = useVmConfig(name);
  const host = useVmCreateOptions();
  const sources = useVmNicSources();
  if (config.data && !host.isLoading && !sources.isLoading)
    return (
      <EditVmForm
        config={config.data}
        host={host.data}
        sources={sources.data ?? networks.map((n) => ({ kind: 'network' as const, name: n.name, note: n.subnet }))}
        isos={isos}
        volumes={volumes}
        pools={pools}
        onClose={onClose}
      />
    );
  if (!config.error) return null;
  return (
    <Dialog
      title={t('Edit {name}', { name })}
      width="34rem"
      onClose={onClose}
      footer={
        <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
          {t('Close')}
        </Button>
      }
    >
      <p className="text-[0.8rem] whitespace-pre-wrap text-red">{config.error.message}</p>
    </Dialog>
  );
}
