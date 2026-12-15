// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useCreateLvmGroup } from '../api/actions/use-create-lvm-group';
import { useInstallLvm } from '../api/actions/use-install-lvm';
import { useLvmOverview } from '../api/queries';
import { INPUT, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { DrivePicker } from './drive-picker';
import { LvmGroupCard } from './lvm-group-card';
import { PoolInstallPrompt } from './pool-install-prompt';
import { t as tr } from '@/lib/i18n';

const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.+-]{0,60}$/;

/** LVM: volume groups made of drives, cut into logical volumes that can grow later. */
export function LvmPanel({ onTask }: { onTask: (t: HostTask) => void }) {
  const fb = useFeedback();
  const lvm = useLvmOverview(true);
  const install = useInstallLvm();
  const create = useCreateLvmGroup();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const d = lvm.data;
  const problem = !name ? 'Give the group a name' : !NAME.test(name) ? 'The name uses letters, digits, "_", "-", "+" and "."' : d?.groups.some((g) => g.name === name) ? `A volume group named ${name} already exists` : !picked.length ? 'Choose at least one drive' : null;
  const close = () => {
    setCreating(false);
    setName('');
    setPicked([]);
  };

  return (
    <div className="flex flex-col gap-[0.7rem]">
      <div className="flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 text-[0.76rem] text-ink-2">{tr('A volume group pools the space of its drives; logical volumes are cut from it, can grow while in use, and can be snapshotted. No protection against a failed drive on its own.')}</p>
        {d?.installed && !creating && (
          <Btn variant="primary" onClick={() => setCreating(true)}>
            {tr('New volume group')}
          </Btn>
        )}
      </div>
      {lvm.isLoading && <p className="text-[0.8rem] text-ink-2">{tr("Reading the server's volume groups…")}</p>}
      {lvm.error && <p className="text-[0.8rem] text-red">{(lvm.error as Error).message}</p>}
      {d && !d.installed && <PoolInstallPrompt text={tr('LVM is not installed on this server.')} label={tr('Install LVM')} pending={install.isPending} install={() => install.mutateAsync({})} onTask={onTask} />}
      {d?.installed && creating && (
        <div className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]">
          <div className="flex items-center gap-[0.6rem]">
            <label htmlFor="lvm-name" className="text-[0.76rem] text-ink-2">
              {tr('Name')}
            </label>
            <input id="lvm-name" data-autofocus value={name} onChange={(e) => setName(e.target.value.trim())} placeholder={tr('vg0')} maxLength={61} className={`${INPUT} w-[10rem] font-mono`} />
          </div>
          <div className="mt-[0.7rem]">
            <DrivePicker candidates={d.candidates} picked={picked} onChange={setPicked} />
          </div>
          <div className="mt-[0.7rem] flex items-center gap-[0.6rem]">
            <p className="min-w-0 flex-1 text-[0.72rem] text-amber">{problem ?? tr('Everything on {v1} is erased.', { v1: picked.join(', ') })}</p>
            <Btn onClick={close}>{tr('Cancel')}</Btn>
            <Btn
              variant="danger"
              disabled={!!problem || create.isPending}
              onClick={() =>
                create
                  .mutateAsync({ name, devices: picked })
                  .then((r) => {
                    fb.setNotice(tr('Volume group {name} was created. Cut a volume from it below.', { name: r.name }));
                    close();
                  })
                  .catch(reportTo(fb.setError, tr('The volume group could not be created')))
              }
            >
              {create.isPending ? tr('Creating…') : tr('Erase drives and create')}
            </Btn>
          </div>
        </div>
      )}
      {d?.installed && d.groups.length === 0 && !creating && <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-[0.8rem] text-ink-2">{tr('This server has no volume group. Create one from free drives with “New volume group”.')}</p>}
      {d?.groups.map((g) => <LvmGroupCard key={g.name} group={g} candidates={d.candidates} onTask={onTask} />)}
    </div>
  );
}
