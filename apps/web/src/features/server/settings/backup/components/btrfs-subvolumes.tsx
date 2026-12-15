// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { BtrfsSubvolume, BtrfsVolume } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { useCreateBtrfsSubvolume } from '../api/actions/use-create-btrfs-subvolume';
import { useDeleteBtrfsSubvolume } from '../api/actions/use-delete-btrfs-subvolume';
import { useSnapshotBtrfsSubvolume } from '../api/actions/use-snapshot-btrfs-subvolume';
import { INPUT, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { t } from '@/lib/i18n';

const PATH = /^[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/;

/** Subvolumes and snapshots of a mounted volume. */
export function BtrfsSubvolumes({ volume: v }: { volume: BtrfsVolume }) {
  const fb = useFeedback();
  const name = v.label ?? v.uuid.slice(0, 8);
  const id = { uuid: v.uuid, name };
  const create = useCreateBtrfsSubvolume();
  const snapshot = useSnapshotBtrfsSubvolume();
  const del = useDeleteBtrfsSubvolume();
  const [path, setPath] = useState('');
  const [confirm, setConfirm] = useState<BtrfsSubvolume | null>(null);
  const take = (source?: string) =>
    snapshot
      .mutateAsync({ ...id, ...(source && { source }) })
      .then((r) => fb.setNotice(t('Snapshot {path} was taken', { path: r.path })))
      .catch(reportTo(fb.setError, t('The snapshot could not be taken')));

  return (
    <>
      {confirm && (
        <ConfirmDialog
          title={t('Delete {v1} {path}?', { v1: confirm.snapshot ? 'snapshot' : 'subvolume', path: confirm.path })}
          body={confirm.snapshot ? t('{path} is deleted. What it was taken from is not touched.', { path: confirm.path }) : t('Everything in {mountPoint}/{path} is lost. Snapshots taken of it are kept.', { mountPoint: v.mountPoint, path: confirm.path })}
          confirm={t('Delete')}
          onConfirm={() => del.mutateAsync({ ...id, path: confirm.path }).then(() => fb.setNotice(t('{path} was deleted', { path: confirm.path })))}
          onClose={() => setConfirm(null)}
        />
      )}
      {v.subvolumes.length === 0 ? (
        <p className="py-[0.7rem] text-[0.76rem] text-ink-2">{t('No subvolume yet. A subvolume is a folder of the volume that can be snapshotted on its own.')}</p>
      ) : (
        <div className="max-h-[14rem] overflow-y-auto">
          <table className="w-full text-left text-[0.75rem]">
            <tbody>
              {v.subvolumes.map((s) => (
                <tr key={s.id} className="border-b border-white/5 last:border-0">
                  <td className="max-w-[24rem] truncate py-[0.35rem] font-mono text-white" title={`${v.mountPoint}/${s.path}`}>
                    {s.path}
                  </td>
                  <td className="w-[11rem] py-[0.35rem]">
                    <span className="inline-flex gap-[0.3rem]">
                      {s.snapshot && <Badge tone="blue">{t('Snapshot')}</Badge>}
                      {s.readOnly && <Badge tone="gray">{t('Read-only')}</Badge>}
                    </span>
                  </td>
                  <td className="py-[0.35rem] text-right">
                    <span className="inline-flex gap-[0.4rem]">
                      {!s.snapshot && (
                        <Btn size="xs" disabled={snapshot.isPending} onClick={() => take(s.path)}>
                          {t('Snapshot')}
                        </Btn>
                      )}
                      <Btn size="xs" variant="danger" onClick={() => setConfirm(s)}>
                        {t('Delete')}
                      </Btn>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-[0.6rem] flex items-center gap-[0.5rem]">
        <input aria-label={t('New subvolume path')} value={path} onChange={(e) => setPath(e.target.value.trim())} placeholder={t('new subvolume, e.g. photos')} maxLength={200} className={`${INPUT} min-w-0 flex-1 font-mono`} />
        <Btn
          variant="primary"
          disabled={!PATH.test(path) || create.isPending}
          onClick={() =>
            create
              .mutateAsync({ ...id, path })
              .then(() => {
                fb.setNotice(t('Subvolume {path} was created at {mountPoint}/{path2}', { path, mountPoint: v.mountPoint, path2: path }));
                setPath('');
              })
              .catch(reportTo(fb.setError, t('The subvolume could not be created')))
          }
        >
          {create.isPending ? t('Creating…') : t('Create subvolume')}
        </Btn>
        <Btn disabled={snapshot.isPending} title={t('A read-only snapshot of everything on the volume that is not in a subvolume')} onClick={() => take()}>
          {t('Snapshot the top level')}
        </Btn>
      </div>
    </>
  );
}
