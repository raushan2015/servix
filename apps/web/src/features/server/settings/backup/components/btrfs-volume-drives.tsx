// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { BtrfsDevice, BtrfsVolume, HostTask, RaidCandidate } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { StatusDot } from '@/features/server/settings/components/status-dot';
import { useAddBtrfsDrive } from '../api/actions/use-add-btrfs-drive';
import { useRemoveBtrfsDrive } from '../api/actions/use-remove-btrfs-drive';
import { useReplaceBtrfsDrive } from '../api/actions/use-replace-btrfs-drive';
import { SELECT, poolSize, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { t as tr } from '@/lib/i18n';

/** The drives of a mounted volume: add one, take one out, or put a new one in the place of another. */
export function BtrfsVolumeDrives({ volume: v, candidates, onTask }: { volume: BtrfsVolume & { mountPoint: string | null }; candidates: RaidCandidate[]; onTask: (t: HostTask) => void }) {
  const fb = useFeedback();
  const name = v.label ?? v.uuid.slice(0, 8);
  const id = { uuid: v.uuid, name };
  const add = useAddBtrfsDrive();
  const remove = useRemoveBtrfsDrive();
  const replace = useReplaceBtrfsDrive();
  const [toAdd, setToAdd] = useState('');
  const [how, setHow] = useState('add');
  const [confirm, setConfirm] = useState<BtrfsDevice | null>(null);
  const present = v.devices.filter((d) => d.path);

  return (
    <>
      {confirm && (
        <ConfirmDialog
          title={tr('Take {v1} out of {name}?', { v1: confirm.path ?? 'the missing drive', name })}
          body={confirm.path ? tr('What {path} holds is moved to the other drives first, which can take long on a full drive. The volume stays in use meanwhile. Afterwards the drive is wiped and free.', { path: confirm.path }) : tr('The volume forgets the drive that is gone and rebuilds its copies on the drives that are left.')}
          confirm={tr('Take out')}
          onConfirm={() => remove.mutateAsync({ ...id, device: confirm.path ?? 'missing' }).then(onTask)}
          onClose={() => setConfirm(null)}
        />
      )}
      <table className="w-full text-left text-[0.75rem]">
        <tbody>
          {v.devices.map((d) => (
            <tr key={`${d.devid}-${d.path}`} className="border-b border-white/5 last:border-0">
              <td className="w-[13rem] max-lg:max-w-full truncate py-[0.35rem] font-mono text-white">{d.path ?? tr('Drive {devid}', { devid: d.devid })}</td>
              <td className="w-[11rem] py-[0.35rem] text-ink-2">{d.path ? tr('{v1} of {v2} in use', { v1: poolSize(d.usedBytes), v2: poolSize(d.sizeBytes) }) : '—'}</td>
              <td className="py-[0.35rem]">{!d.path ? <StatusDot tone="red">{tr('Missing')}</StatusDot> : d.errors ? <StatusDot tone="amber">{tr('{errors} error{v2}', { errors: d.errors, v2: d.errors === 1 ? '' : 's' })}</StatusDot> : <StatusDot tone="green">{tr('Online')}</StatusDot>}</td>
              <td className="py-[0.35rem] text-right">
                <Btn size="xs" disabled={!!v.busy || remove.isPending || (!!d.path && present.length < 2)} title={d.path && present.length < 2 ? tr('The only drive of the volume') : undefined} onClick={() => setConfirm(d)}>
                  {tr('Take out')}
                </Btn>
              </td>
            </tr>
          ))}
          {v.missing > 0 && !v.devices.some((d) => !d.path) && (
            <tr>
              <td colSpan={4} className="py-[0.35rem] text-amber">
                {v.missing} {tr('drive')}{v.missing === 1 ? ' is' : tr('s are')} {tr('missing — add a drive below in its place.')}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="mt-[0.6rem] flex items-center gap-[0.5rem]">
        <select aria-label={tr('Drive to add to {name}', { name })} value={toAdd} onChange={(e) => setToAdd(e.target.value)} className={`${SELECT} min-w-0 flex-1`}>
          <option value="">{candidates.length ? tr('Choose a free drive…') : tr('No free drive to add')}</option>
          {candidates.map((c) => (
            <option key={c.path} value={c.path}>
              {c.path} — {c.description}
            </option>
          ))}
        </select>
        <select aria-label={tr('How the drive is used')} value={how} onChange={(e) => setHow(e.target.value)} className={`${SELECT} w-[15rem] max-lg:max-w-full`}>
          <option value="add">{tr('As more space')}</option>
          {v.devices.map((d) => (
            <option key={`${d.devid}-${d.path}`} value={d.path ? `path:${d.path}` : `devid:${d.devid}`}>
              {tr('In place of')} {d.path ?? tr('the missing drive {devid}', { devid: d.devid })}
            </option>
          ))}
        </select>
        <Btn
          variant="primary"
          disabled={!toAdd || !!v.busy || add.isPending || replace.isPending}
          onClick={() => {
            const done = () => {
              setToAdd('');
              setHow('add');
            };
            if (how === 'add')
              add
                .mutateAsync({ ...id, device: toAdd })
                .then(() => {
                  fb.setNotice(tr('{toAdd} was added to {name}. A balance spreads the data over it.', { toAdd, name }));
                  done();
                })
                .catch(reportTo(fb.setError, tr('The drive could not be added')));
            else
              replace
                .mutateAsync({ ...id, device: toAdd, ...(how.startsWith('devid:') ? { devid: Number(how.slice(6)) } : { target: how.slice(5) }) })
                .then((t) => {
                  onTask(t);
                  done();
                })
                .catch(reportTo(fb.setError, tr('The replacement could not start')));
          }}
        >
          {add.isPending || replace.isPending ? tr('Adding…') : tr('Add (erases it)')}
        </Btn>
      </div>
    </>
  );
}
