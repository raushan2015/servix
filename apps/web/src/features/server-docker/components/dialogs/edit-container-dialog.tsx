// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ContainerDetail, NetworkItem } from '@servix/types';
import { Button } from '@servix/ui';
import { Dialog } from '@/components/form/dialog';
import { t } from '@/lib/i18n';
import { useContainerSettings, useDockerCreateOptions } from '../../api/queries';
import { EditContainerForm } from './edit-container/edit-container-form';

/** Edit Container: reads the container's settings and what the server can give a container, then shows the form filled with them. */
export function EditContainerDialog({ c, networks, onClose, onRemade }: { c: ContainerDetail; networks: NetworkItem[]; onClose: () => void; onRemade: (id: string) => void }) {
  const settings = useContainerSettings(c.id);
  const host = useDockerCreateOptions();
  if (settings.data && !host.isLoading) return <EditContainerForm c={c} settings={settings.data} host={host.data} networks={networks} onClose={onClose} onRemade={onRemade} />;
  if (!settings.error) return null;
  return (
    <Dialog
      title={t('Edit {name}', { name: c.name })}
      width="34rem"
      onClose={onClose}
      footer={
        <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
          {t('Close')}
        </Button>
      }
    >
      <p className="text-[0.8rem] whitespace-pre-wrap text-red">{settings.error.message}</p>
    </Dialog>
  );
}
