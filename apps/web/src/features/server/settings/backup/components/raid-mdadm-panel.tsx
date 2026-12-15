// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useInstallMdadm } from '../api/actions/use-install-mdadm';
import { useRaidOverview } from '../api/queries';
import { PoolInstallPrompt } from './pool-install-prompt';
import { RaidArrayCard } from './raid-array-card';
import { RaidCreateForm } from './raid-create-form';
import { t as tr } from '@/lib/i18n';

/** Software RAID arrays (mdadm): build from free drives, replace failed drives, check and delete. */
export function RaidMdadmPanel({ onTask }: { onTask: (t: HostTask) => void }) {
  const raid = useRaidOverview(true);
  const install = useInstallMdadm();
  const [creating, setCreating] = useState(false);
  const d = raid.data;

  return (
    <div className="flex flex-col gap-[0.7rem]">
      <div className="flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 text-[0.76rem] text-ink-2">{tr('Classic Linux software RAID. A new array is formatted and mounted on the Storage page.')}</p>
        {d?.installed && !creating && (
          <Btn variant="primary" onClick={() => setCreating(true)}>
            {tr('New array')}
          </Btn>
        )}
      </div>
      {raid.isLoading && <p className="text-[0.8rem] text-ink-2">{tr("Reading the server's arrays…")}</p>}
      {raid.error && <p className="text-[0.8rem] text-red">{(raid.error as Error).message}</p>}
      {d && !d.installed && <PoolInstallPrompt text={tr('mdadm, the tool that builds and repairs software RAID arrays, is not installed on this server.')} label={tr('Install mdadm')} pending={install.isPending} install={() => install.mutateAsync({})} onTask={onTask} />}
      {d?.installed && creating && <RaidCreateForm candidates={d.candidates} onDone={() => setCreating(false)} />}
      {d?.installed && d.arrays.length === 0 && !creating && <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-[0.8rem] text-ink-2">{tr('This server has no RAID array. Build one from two or more free drives with “New array”.')}</p>}
      {d?.arrays.map((a) => <RaidArrayCard key={a.name} array={a} candidates={d.candidates} />)}
    </div>
  );
}
