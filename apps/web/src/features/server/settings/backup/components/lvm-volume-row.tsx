// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { LvmGroup, LvmVolume } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { useDeleteLvmVolume } from '../api/actions/use-delete-lvm-volume';
import { useExtendLvmVolume } from '../api/actions/use-extend-lvm-volume';
import { useMountLvmVolume } from '../api/actions/use-mount-lvm-volume';
import { useRollbackLvmSnapshot } from '../api/actions/use-rollback-lvm-snapshot';
import { useSnapshotLvmVolume } from '../api/actions/use-snapshot-lvm-volume';
import { useUnmountLvmVolume } from '../api/actions/use-unmount-lvm-volume';
import { INPUT, poolSize, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { t } from '@/lib/i18n';

const GB = 1024 ** 3;

/** One logical volume (or snapshot): grow, snapshot, mount, roll back, delete. */
export function LvmVolumeRow({ group: g, volume: v }: { group: LvmGroup; volume: LvmVolume }) {
  const fb = useFeedback();
  const id = { group: g.name, volume: v.name };
  const extend = useExtendLvmVolume();
  const snapshot = useSnapshotLvmVolume();
  const mount = useMountLvmVolume();
  const unmount = useUnmountLvmVolume();
  const rollback = useRollbackLvmSnapshot();
  const del = useDeleteLvmVolume();
  const [growing, setGrowing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'delete' | 'rollback' | null>(null);
  const snap = !!v.snapshotOf;
  const swap = v.fsType === 'swap';
  const add = growing?.trim() === '' ? null : Math.round(Number(growing) * GB);
  const growOk = growing !== null && (add === null || (Number.isFinite(add) && add >= 4 * 1024 * 1024 && add <= g.freeBytes));
  const where = v.mountPoint === 'swap' ? 'swap, in use' : v.mountPoint ? `${v.fsType} at ${v.mountPoint}${v.usedBytes !== null ? ` · ${poolSize(v.usedBytes)} used` : ''}` : v.fsType ? `${v.fsType}, not mounted` : 'not formatted';

  return (
    <div className="border-b border-white/5 py-[0.4rem] last:border-0">
      {confirm === 'delete' && (
        <ConfirmDialog
          title={t('Delete {v1} {name}?', { v1: snap ? 'snapshot' : 'volume', name: v.name })}
          body={snap ? t('{name} is deleted. {snapshotOf} itself is not touched.', { name: v.name, snapshotOf: v.snapshotOf }) : t('Everything stored on {name}/{name2} ({v3}) is lost. Its space goes back to the group.', { name: g.name, name2: v.name, v3: poolSize(v.sizeBytes) })}
          confirm={t('Delete')}
          onConfirm={() => del.mutateAsync(id).then(() => fb.setNotice(t('{name} was deleted', { name: v.name })))}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm === 'rollback' && (
        <ConfirmDialog
          title={t('Roll {snapshotOf} back?', { snapshotOf: v.snapshotOf })}
          body={t('{snapshotOf} is put back to how it was when {name} was taken. Every change since then is lost, and the snapshot is used up by it.', { snapshotOf: v.snapshotOf, name: v.name })}
          confirm={t('Roll back')}
          onConfirm={() => rollback.mutateAsync(id).then(() => fb.setNotice(t('{snapshotOf} was rolled back', { snapshotOf: v.snapshotOf })))}
          onClose={() => setConfirm(null)}
        />
      )}
      <div className="flex items-center gap-[0.6rem] text-[0.75rem]">
        <span className="w-[13rem] max-lg:max-w-full shrink-0 truncate font-mono text-white" title={v.path}>
          {v.name}
        </span>
        <span className="w-[4.5rem] shrink-0 text-ink-2">{poolSize(v.sizeBytes)}</span>
        <span className="min-w-0 flex-1 truncate text-ink-2" title={where}>
          {snap ? t('Snapshot of {snapshotOf}{v2}', { snapshotOf: v.snapshotOf, v2: v.snapshotUsedPercent !== null ? ` · ${v.snapshotUsedPercent}% of its space used` : '' }) : where}
        </span>
        {v.system && <Badge tone="blue">{t('System')}</Badge>}
        <span className="inline-flex shrink-0 gap-[0.4rem]">
          {snap ? (
            <Btn size="xs" onClick={() => setConfirm('rollback')}>
              {t('Roll back')}
            </Btn>
          ) : (
            <>
              <Btn size="xs" disabled={g.freeBytes < 4 * 1024 * 1024} title={g.freeBytes < 4 * 1024 * 1024 ? t('The group has no free space — add a drive to it') : undefined} onClick={() => setGrowing(growing === null ? '' : null)}>
                {t('Grow')}
              </Btn>
              <Btn size="xs" disabled={swap || snapshot.isPending || g.freeBytes < 4 * 1024 * 1024} onClick={() => snapshot.mutateAsync(id).then((r) => fb.setNotice(t('Snapshot {name} was taken', { name: r.name }))).catch(reportTo(fb.setError, t('The snapshot could not be taken')))}>
                {t('Snapshot')}
              </Btn>
            </>
          )}
          {v.mountPoint && !swap ? (
            <Btn size="xs" disabled={v.system || unmount.isPending} title={v.system ? t('Used by the running system') : undefined} onClick={() => unmount.mutateAsync(id).then(() => fb.setNotice(t('{name} was unmounted', { name: v.name }))).catch(reportTo(fb.setError, t('The volume could not be unmounted')))}>
              {t('Unmount')}
            </Btn>
          ) : (
            <Btn size="xs" disabled={!v.fsType || swap || mount.isPending} title={!v.fsType ? t('No file system: format it on the Storage page, or delete it and create it with one') : undefined} onClick={() => mount.mutateAsync(id).then((r) => fb.setNotice(t('{name} is mounted at {mountPoint}', { name: v.name, mountPoint: r.mountPoint }))).catch(reportTo(fb.setError, t('The volume could not be mounted')))}>
              {t('Mount')}
            </Btn>
          )}
          <Btn size="xs" variant="danger" disabled={v.system || !!v.mountPoint} title={v.system ? t('Holds the running system') : v.mountPoint ? t('Unmount it first') : undefined} onClick={() => setConfirm('delete')}>
            {t('Delete')}
          </Btn>
        </span>
      </div>
      {growing !== null && (
        <form
          className="mt-[0.4rem] flex items-center gap-[0.5rem] pl-[13.6rem]"
          onSubmit={(e) => {
            e.preventDefault();
            extend
              .mutateAsync({ ...id, addBytes: add })
              .then(() => {
                fb.setNotice(add === null ? t('{name} now uses all the free space of {name2}', { name: v.name, name2: g.name }) : t('{name} is {v2} GB larger', { name: v.name, v2: growing.trim() }));
                setGrowing(null);
              })
              .catch(reportTo(fb.setError, t('The volume could not be made larger')));
          }}
        >
          <input data-autofocus aria-label={t('GB to add to {name}', { name: v.name })} value={growing} onChange={(e) => setGrowing(e.target.value)} placeholder={t('GB to add (empty = all {v1} free)', { v1: poolSize(g.freeBytes) })} className={`${INPUT} w-[17rem] max-lg:max-w-full`} />
          <Btn type="submit" variant="primary" disabled={!growOk || extend.isPending}>
            {extend.isPending ? t('Growing…') : t('Make larger')}
          </Btn>
          <Btn onClick={() => setGrowing(null)}>{t('Cancel')}</Btn>
        </form>
      )}
    </div>
  );
}
