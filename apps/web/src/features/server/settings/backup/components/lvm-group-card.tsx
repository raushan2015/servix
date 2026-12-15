// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask, LvmGroup, RaidCandidate } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { useDeleteLvmGroup } from '../api/actions/use-delete-lvm-group';
import { useExtendLvmGroup } from '../api/actions/use-extend-lvm-group';
import { useReduceLvmGroup } from '../api/actions/use-reduce-lvm-group';
import { SELECT, poolSize, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { LvmVolumeCreate } from './lvm-volume-create';
import { LvmVolumeRow } from './lvm-volume-row';
import { t as tr, tk } from '@/lib/i18n';

const SECTIONS = [tk('Volumes'), tk('Drives')] as const;

/** One volume group: its logical volumes, and the drives it is made of. */
export function LvmGroupCard({ group: g, candidates, onTask }: { group: LvmGroup; candidates: RaidCandidate[]; onTask: (t: HostTask) => void }) {
  const fb = useFeedback();
  const extend = useExtendLvmGroup();
  const reduce = useReduceLvmGroup();
  const del = useDeleteLvmGroup();
  const [section, setSection] = useState<(typeof SECTIONS)[number]>('Volumes');
  const [toAdd, setToAdd] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'delete' } | { kind: 'reduce'; device: string } | null>(null);

  return (
    <div className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]">
      {confirm?.kind === 'delete' && (
        <ConfirmDialog title={tr('Delete volume group {name}?', { name: g.name })} body={tr('The group is deleted and its {length} drive{v2} freed.', { length: g.devices.length, v2: g.devices.length === 1 ? ' is' : 's are' })} confirm={tr('Delete group')} onConfirm={() => del.mutateAsync({ group: g.name }).then(() => fb.setNotice(tr('Volume group {name} was deleted; its drives are free', { name: g.name })))} onClose={() => setConfirm(null)} />
      )}
      {confirm?.kind === 'reduce' && (
        <ConfirmDialog
          title={tr('Take {device} out of {name}?', { device: confirm.device, name: g.name })}
          body={tr('What {device} holds is moved to the other drives of the group first, which can take long on a full drive. The volumes stay in use meanwhile. Afterwards the drive is free.', { device: confirm.device })}
          confirm={tr('Take out')}
          onConfirm={() => reduce.mutateAsync({ group: g.name, device: confirm.device }).then(onTask)}
          onClose={() => setConfirm(null)}
        />
      )}

      <div className="flex items-center gap-[0.6rem] text-[0.8rem]">
        <span className="font-mono font-semibold text-white">{g.name}</span>
        {g.system && <Badge tone="blue">{tr('System')}</Badge>}
        <span className="min-w-0 flex-1 truncate text-[0.74rem] text-ink-2">
          {poolSize(g.sizeBytes)} · {poolSize(g.freeBytes)} {tr('free ·')} {g.volumes.length} {tr('volume')}{g.volumes.length === 1 ? '' : 's'} {tr('on')} {g.devices.length} {tr('drive')}{g.devices.length === 1 ? '' : 's'}
        </span>
        <Btn size="xs" variant="danger" disabled={g.system || g.volumes.length > 0} title={g.system ? tr('Holds the running system') : g.volumes.length ? tr('Delete its volumes first') : undefined} onClick={() => setConfirm({ kind: 'delete' })}>
          {tr('Delete')}
        </Btn>
      </div>

      <div role="tablist" className="mt-[0.6rem] flex gap-[1rem] border-b border-white/5 text-[0.74rem]">
        {SECTIONS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={s === section} onClick={() => setSection(s)} className={`-mb-px border-b-2 pb-[0.35rem] ${s === section ? 'border-brand text-white' : 'border-transparent text-ink-2 hover:text-white'}`}>
            {tr(s)} ({s === 'Volumes' ? g.volumes.length : g.devices.length})
          </button>
        ))}
      </div>

      {section === 'Volumes' && (
        <>
          {g.volumes.length === 0 ? (
            <p className="py-[0.7rem] text-[0.76rem] text-ink-2">{tr("No volume yet. Cut one from the group's {v1} below.", { v1: poolSize(g.freeBytes) })}</p>
          ) : (
            <div className="max-h-[15rem] overflow-y-auto">
              {g.volumes.map((v) => (
                <LvmVolumeRow key={v.name} group={g} volume={v} />
              ))}
            </div>
          )}
          <LvmVolumeCreate group={g} />
        </>
      )}

      {section === 'Drives' && (
        <>
          <table className="w-full text-left text-[0.75rem]">
            <tbody>
              {g.devices.map((d) => (
                <tr key={d.path} className="border-b border-white/5 last:border-0">
                  <td className="w-[13rem] max-lg:max-w-full truncate py-[0.35rem] font-mono text-white">{d.path}</td>
                  <td className="py-[0.35rem] text-ink-2">
                    {tr('{v1} of {v2} in use', { v1: poolSize(d.sizeBytes - d.freeBytes), v2: poolSize(d.sizeBytes) })}
                  </td>
                  <td className="py-[0.35rem] text-right">
                    <Btn size="xs" disabled={g.devices.length < 2 || reduce.isPending} title={g.devices.length < 2 ? tr('The only drive of the group') : undefined} onClick={() => setConfirm({ kind: 'reduce', device: d.path })}>
                      {tr('Take out')}
                    </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-[0.6rem] flex items-center gap-[0.5rem]">
            <select aria-label={tr('Drive to add to {name}', { name: g.name })} value={toAdd} onChange={(e) => setToAdd(e.target.value)} className={`${SELECT} min-w-0 flex-1`}>
              <option value="">{candidates.length ? tr('Choose a free drive…') : tr('No free drive to add')}</option>
              {candidates.map((c) => (
                <option key={c.path} value={c.path}>
                  {c.path} — {c.description}
                </option>
              ))}
            </select>
            <Btn
              variant="primary"
              disabled={!toAdd || extend.isPending}
              onClick={() =>
                extend
                  .mutateAsync({ group: g.name, device: toAdd })
                  .then(() => {
                    fb.setNotice(tr('{toAdd} was added to {name}; its space can go to new or grown volumes', { toAdd, name: g.name }));
                    setToAdd('');
                  })
                  .catch(reportTo(fb.setError, tr('The drive could not be added')))
              }
            >
              {extend.isPending ? tr('Adding…') : tr('Add (erases it)')}
            </Btn>
          </div>
        </>
      )}
    </div>
  );
}
