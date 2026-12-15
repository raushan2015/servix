// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { RaidArray, RaidCandidate } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { StatusDot, type Tone } from '@/features/server/settings/components/status-dot';
import { useAddRaidDrive } from '../api/actions/use-add-raid-drive';
import { useCheckRaid } from '../api/actions/use-check-raid';
import { useDeleteRaid } from '../api/actions/use-delete-raid';
import { useFailRaidDrive } from '../api/actions/use-fail-raid-drive';
import { useRemoveRaidDrive } from '../api/actions/use-remove-raid-drive';
import { useFeedback } from '../../use-feedback';
import { t } from '@/lib/i18n';

const TONE: Record<RaidArray['status'], Tone> = { Healthy: 'green', Degraded: 'amber', Rebuilding: 'blue', Failed: 'red', Inactive: 'gray' };
const MEMBER: Record<RaidArray['members'][number]['state'], { tone: Tone; label: string }> = {
  active: { tone: 'green', get label() { return t('Active'); } },
  spare: { tone: 'blue', get label() { return t('Spare'); } },
  rebuilding: { tone: 'blue', get label() { return t('Rebuilding'); } },
  faulty: { tone: 'red', get label() { return t('Failed'); } },
};

const gb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);

/** One array: its state, its drives, and what can be done to them. */
export function RaidArrayCard({ array: a, candidates }: { array: RaidArray; candidates: RaidCandidate[] }) {
  const fb = useFeedback();
  const add = useAddRaidDrive();
  const fail = useFailRaidDrive();
  const remove = useRemoveRaidDrive();
  const check = useCheckRaid();
  const del = useDeleteRaid();
  const [toAdd, setToAdd] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'fail'; device: string } | { kind: 'delete' } | null>(null);
  const missing = a.raidDevices - a.members.filter((m) => m.state === 'active' || m.state === 'rebuilding').length;
  const report = (what: string) => (e: Error) => e.message !== 'Cancelled' && fb.setError(e.message || what);

  return (
    <div className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]">
      {confirm?.kind === 'fail' && (
        <ConfirmDialog
          title={t('Mark {device} as failed?', { device: confirm.device })}
          body={t('{name} stops using this drive and runs without it until a replacement is added. Do this before pulling a drive out.', { name: a.name })}
          confirm={t('Mark as failed')}
          onConfirm={() => fail.mutateAsync({ array: a.name, device: confirm.device }).then(() => fb.setNotice(t('{device} is marked as failed in {name}', { device: confirm.device, name: a.name })))}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === 'delete' && (
        <ConfirmDialog
          title={t('Delete RAID array {name}?', { name: a.name })}
          body={t('The array is stopped and its {length} drives are freed. Everything stored on {name} ({v3}) is lost.', { length: a.members.length, name: a.name, v3: gb(a.sizeBytes) })}
          confirm={t('Delete array')}
          onConfirm={() => del.mutateAsync({ array: a.name }).then(() => fb.setNotice(t('RAID array {name} was deleted; its drives are free', { name: a.name })))}
          onClose={() => setConfirm(null)}
        />
      )}

      <div className="flex items-center gap-[0.7rem] text-[0.8rem]">
        <span className="font-mono font-semibold text-white">{a.path}</span>
        <StatusDot tone={TONE[a.status]}>{a.progress ? `${a.status} · ${a.progress}` : a.status}</StatusDot>
        <span className="min-w-0 flex-1 truncate text-[0.74rem] text-ink-2" title={a.state}>
          {a.level.replace('raid', 'RAID ')} · {gb(a.sizeBytes)} · {a.mountPoint ? t('mounted at {mountPoint}', { mountPoint: a.mountPoint }) : a.fsType ? t('{fsType}, not mounted', { fsType: a.fsType }) : t('not formatted')}
        </span>
        <Btn size="xs" disabled={a.level === 'raid0' || a.status !== 'Healthy' || !!a.progress || check.isPending} onClick={() => check.mutateAsync({ array: a.name }).then(() => fb.setNotice(t('Checking {name}; progress shows here', { name: a.name }))).catch(report(t('The check could not start')))}>
          {t('Check')}
        </Btn>
        <Btn size="xs" variant="danger" disabled={a.system || !!a.mountPoint} title={a.system ? t('Holds the running system') : a.mountPoint ? t('Unmount it on the Storage page first') : undefined} onClick={() => setConfirm({ kind: 'delete' })}>
          {t('Delete')}
        </Btn>
      </div>

      <table className="mt-[0.6rem] w-full text-left text-[0.75rem]">
        <tbody>
          {a.members.map((m) => (
            <tr key={m.device} className="border-t border-white/5">
              <td className="w-[10rem] py-[0.35rem] font-mono text-white">{m.device}</td>
              <td className="py-[0.35rem]">
                <StatusDot tone={MEMBER[m.state].tone}>{MEMBER[m.state].label}</StatusDot>
              </td>
              <td className="py-[0.35rem] text-right">
                {m.state === 'active' || m.state === 'rebuilding' ? (
                  <Btn size="xs" disabled={a.level === 'raid0'} onClick={() => setConfirm({ kind: 'fail', device: m.device })}>
                    {t('Mark as failed')}
                  </Btn>
                ) : (
                  <Btn size="xs" disabled={remove.isPending} onClick={() => remove.mutateAsync({ array: a.name, device: m.device }).then(() => fb.setNotice(t('{device} was removed from {name} and is free', { device: m.device, name: a.name }))).catch(report(t('The drive could not be removed')))}>
                    {t('Remove')}
                  </Btn>
                )}
              </td>
            </tr>
          ))}
          {missing > 0 && (
            <tr className="border-t border-white/5">
              <td colSpan={3} className="py-[0.35rem] text-amber">
                {missing} {t('drive')}{missing === 1 ? ' is' : t('s are')} {t('missing — add a replacement below and the rebuild starts by itself.')}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {a.level !== 'raid0' && (
        <div className="mt-[0.6rem] flex items-center gap-[0.5rem]">
          <select aria-label={t('Drive to add to {name}', { name: a.name })} value={toAdd} onChange={(e) => setToAdd(e.target.value)} className="h-[1.85rem] min-w-0 flex-1 rounded-[0.35rem] border border-line bg-panel-2 px-[0.5rem] text-[0.74rem] text-white">
            <option value="">{candidates.length ? (missing > 0 ? t('Choose a replacement drive…') : t('Choose a spare drive…')) : t('No free drive to add')}</option>
            {candidates.map((c) => (
              <option key={c.path} value={c.path}>
                {c.path} — {c.description}
              </option>
            ))}
          </select>
          <Btn
            variant="primary"
            disabled={!toAdd || add.isPending}
            onClick={() =>
              add
                .mutateAsync({ array: a.name, device: toAdd })
                .then(() => {
                  fb.setNotice(missing > 0 ? t('{toAdd} was added to {name}; the rebuild has started', { toAdd, name: a.name }) : t('{toAdd} is now a spare of {name}', { toAdd, name: a.name }));
                  setToAdd('');
                })
                .catch(report(t('The drive could not be added')))
            }
          >
            {add.isPending ? t('Adding…') : missing > 0 ? t('Add and rebuild (erases it)') : t('Add as spare (erases it)')}
          </Btn>
        </div>
      )}
    </div>
  );
}
