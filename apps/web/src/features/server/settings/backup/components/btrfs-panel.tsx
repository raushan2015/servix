// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useInstallBtrfs } from '../api/actions/use-install-btrfs';
import { useBtrfsOverview } from '../api/queries';
import { BtrfsCreateForm } from './btrfs-create-form';
import { BtrfsVolumeCard } from './btrfs-volume-card';
import { PoolInstallPrompt } from './pool-install-prompt';
import { t as tr } from '@/lib/i18n';

/** Btrfs volumes: build, grow, repair and scrub them; subvolumes and snapshots inside each. */
export function BtrfsPanel({ onTask }: { onTask: (t: HostTask) => void }) {
  const btrfs = useBtrfsOverview(true);
  const install = useInstallBtrfs();
  const [creating, setCreating] = useState(false);
  const d = btrfs.data;

  return (
    <div className="flex flex-col gap-[0.7rem]">
      <div className="flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 text-[0.76rem] text-ink-2">{tr('A volume joins drives of any size, checks what it reads, and can change its layout while in use. Subvolumes and snapshots live inside it.')}</p>
        {d?.installed && !creating && (
          <Btn variant="primary" onClick={() => setCreating(true)}>
            {tr('New volume')}
          </Btn>
        )}
      </div>
      {btrfs.isLoading && <p className="text-[0.8rem] text-ink-2">{tr("Reading the server's volumes…")}</p>}
      {btrfs.error && <p className="text-[0.8rem] text-red">{(btrfs.error as Error).message}</p>}
      {d && !d.installed && <PoolInstallPrompt text={tr('The Btrfs tools are not installed on this server.')} label={tr('Install Btrfs tools')} pending={install.isPending} install={() => install.mutateAsync({})} onTask={onTask} />}
      {d?.installed && creating && <BtrfsCreateForm candidates={d.candidates} taken={d.volumes.map((v) => v.label ?? '')} onDone={() => setCreating(false)} />}
      {d?.installed && d.volumes.length === 0 && !creating && <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-[0.8rem] text-ink-2">{tr('This server has no Btrfs volume. Build one from free drives with “New volume”.')}</p>}
      {d?.volumes.map((v) => <BtrfsVolumeCard key={v.uuid} volume={v} candidates={d.candidates} onTask={onTask} />)}
    </div>
  );
}
