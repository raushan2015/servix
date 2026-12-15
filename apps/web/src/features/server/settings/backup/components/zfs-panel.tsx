// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useImportZfsPool } from '../api/actions/use-import-zfs-pool';
import { useInstallZfs } from '../api/actions/use-install-zfs';
import { useZfsOverview } from '../api/queries';
import { reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { PoolInstallPrompt } from './pool-install-prompt';
import { ZfsCreateForm } from './zfs-create-form';
import { ZfsPoolCard } from './zfs-pool-card';
import { t as tr } from '@/lib/i18n';

/** ZFS pools: build, repair and scrub them; datasets and snapshots inside each. */
export function ZfsPanel({ onTask }: { onTask: (t: HostTask) => void }) {
  const fb = useFeedback();
  const zfs = useZfsOverview(true);
  const install = useInstallZfs();
  const imp = useImportZfsPool();
  const [creating, setCreating] = useState(false);
  const d = zfs.data;

  return (
    <div className="flex flex-col gap-[0.7rem]">
      <div className="flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 text-[0.76rem] text-ink-2">{tr('A pool checks every block it reads and repairs it from a second copy. It is mounted as soon as it is built; datasets and snapshots live inside it.')}</p>
        {d?.installed && !creating && (
          <Btn variant="primary" onClick={() => setCreating(true)}>
            {tr('New pool')}
          </Btn>
        )}
      </div>
      {zfs.isLoading && <p className="text-[0.8rem] text-ink-2">{tr("Reading the server's pools…")}</p>}
      {zfs.error && <p className="text-[0.8rem] text-red">{(zfs.error as Error).message}</p>}
      {d && !d.installed && <PoolInstallPrompt text={tr('ZFS is not installed on this server. Installing adds the zpool and zfs tools and loads the kernel module.')} label={tr('Install ZFS')} pending={install.isPending} install={() => install.mutateAsync({})} onTask={onTask} />}
      {d?.installed && creating && <ZfsCreateForm candidates={d.candidates} taken={d.pools.map((p) => p.name)} onDone={() => setCreating(false)} />}
      {d?.importable.map((p) => (
        <div key={p.id} className="flex items-center gap-[0.8rem] rounded-[0.4rem] border border-brand/40 bg-brand/10 p-[0.8rem] text-[0.78rem] text-ink-2">
          <span className="min-w-0 flex-1">
            {tr('The drives hold a pool that is not in use:')} <span className="font-mono text-white">{p.name}</span> ({p.state.toLowerCase()}{tr('). It was exported, or comes from another server.')}
          </span>
          <Btn
            variant="primary"
            disabled={imp.isPending}
            onClick={() =>
              imp
                .mutateAsync({ id: p.id, name: p.name })
                // A pool last used by another server says so and wants to be told twice.
                .catch((e: Error) => (/another system|-f\b/.test(e.message) ? imp.mutateAsync({ id: p.id, name: p.name, force: true }) : Promise.reject(e)))
                .then(() => fb.setNotice(tr('ZFS pool {name} is in use again', { name: p.name })))
                .catch(reportTo(fb.setError, tr('The pool could not be imported')))
            }
          >
            {imp.isPending ? tr('Importing…') : tr('Import')}
          </Btn>
        </div>
      ))}
      {d?.installed && d.pools.length === 0 && d.importable.length === 0 && !creating && <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-[0.8rem] text-ink-2">{tr('This server has no ZFS pool. Build one from free drives with “New pool”.')}</p>}
      {d?.pools.map((p) => <ZfsPoolCard key={p.name} pool={p} candidates={d.candidates} />)}
    </div>
  );
}
