// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { ZfsPool, ZfsSnapshot } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { useDestroyZfsSnapshot } from '../api/actions/use-destroy-zfs-snapshot';
import { useRollbackZfsSnapshot } from '../api/actions/use-rollback-zfs-snapshot';
import { poolDate, poolSize } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { t } from '@/lib/i18n';

/** Snapshots of a pool's datasets, newest first: roll a dataset back to one, or delete it. */
export function ZfsSnapshots({ pool: p }: { pool: ZfsPool }) {
  const fb = useFeedback();
  const rollback = useRollbackZfsSnapshot();
  const destroy = useDestroyZfsSnapshot();
  const [confirm, setConfirm] = useState<{ kind: 'rollback' | 'delete'; snap: ZfsSnapshot } | null>(null);
  const snaps = [...p.snapshots].reverse();

  if (!snaps.length) return <p className="py-[0.7rem] text-[0.76rem] text-ink-2">{t('No snapshot yet. Take one with “Snapshot” next to a dataset: it keeps the dataset as it is now and takes no space until files change.')}</p>;
  return (
    <>
      {confirm?.kind === 'rollback' && (
        <ConfirmDialog
          title={t('Roll {dataset} back?', { dataset: confirm.snap.dataset })}
          body={t('{dataset} is put back to how it was at {v2}. Every change since then and every later snapshot of it are lost.', { dataset: confirm.snap.dataset, v2: poolDate(confirm.snap.createdAt) })}
          confirm={t('Roll back')}
          onConfirm={() => rollback.mutateAsync({ snapshot: confirm.snap.name }).then(() => fb.setNotice(t('{dataset} was rolled back to {v2}', { dataset: confirm.snap.dataset, v2: confirm.snap.name.split('@')[1] })))}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm?.kind === 'delete' && (
        <ConfirmDialog
          title={t('Delete this snapshot?')}
          body={t('{name} is deleted. The dataset itself is not touched.', { name: confirm.snap.name })}
          confirm={t('Delete snapshot')}
          onConfirm={() => destroy.mutateAsync({ snapshot: confirm.snap.name }).then(() => fb.setNotice(t('Snapshot {name} was deleted', { name: confirm.snap.name })))}
          onClose={() => setConfirm(null)}
        />
      )}
      <div className="max-h-[14rem] overflow-y-auto">
        <table className="w-full text-left text-[0.75rem]">
          <tbody>
            {snaps.map((s) => (
              <tr key={s.name} className="border-b border-white/5 last:border-0">
                <td className="max-w-[22rem] truncate py-[0.35rem] font-mono text-white" title={s.name}>
                  {s.name}
                </td>
                <td className="w-[10rem] py-[0.35rem] text-ink-2">{poolDate(s.createdAt)}</td>
                <td className="w-[5rem] py-[0.35rem] text-ink-2">{poolSize(s.usedBytes)}</td>
                <td className="py-[0.35rem] text-right">
                  <span className="inline-flex gap-[0.4rem]">
                    <Btn size="xs" onClick={() => setConfirm({ kind: 'rollback', snap: s })}>
                      {t('Roll back')}
                    </Btn>
                    <Btn size="xs" variant="danger" onClick={() => setConfirm({ kind: 'delete', snap: s })}>
                      {t('Delete')}
                    </Btn>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
