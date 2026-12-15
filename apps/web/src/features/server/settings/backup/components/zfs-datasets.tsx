// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { ZfsDataset, ZfsPool } from '@servix/types';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { useCreateZfsDataset } from '../api/actions/use-create-zfs-dataset';
import { useCreateZfsSnapshot } from '../api/actions/use-create-zfs-snapshot';
import { useDestroyZfsDataset } from '../api/actions/use-destroy-zfs-dataset';
import { useUpdateZfsDataset } from '../api/actions/use-update-zfs-dataset';
import { INPUT, SELECT, poolSize, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { t } from '@/lib/i18n';

const COMPRESSION = ['lz4', 'zstd', 'gzip', 'on', 'off'];
const GB = 1024 ** 3;
const NAME = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,60}$/;

/** Datasets of a pool: each has its own size limit, compression and snapshots. */
export function ZfsDatasets({ pool: p }: { pool: ZfsPool }) {
  const fb = useFeedback();
  const create = useCreateZfsDataset();
  const update = useUpdateZfsDataset();
  const snapshot = useCreateZfsSnapshot();
  const destroy = useDestroyZfsDataset();
  const [parent, setParent] = useState(p.name);
  const [name, setName] = useState('');
  const [limit, setLimit] = useState('');
  const [editing, setEditing] = useState<{ name: string; limit: string } | null>(null);
  const [confirm, setConfirm] = useState<ZfsDataset | null>(null);
  const quota = (text: string) => (text.trim() === '' ? null : Math.round(Number(text) * GB));
  const limitOk = (text: string) => text.trim() === '' || (Number(text) > 0 && Number.isFinite(Number(text)));

  return (
    <>
      {confirm && (
        <ConfirmDialog
          title={t('Destroy dataset {name}?', { name: confirm.name })}
          body={t('Everything in {name} ({v2}), the datasets under it and all their snapshots are lost.', { name: confirm.name, v2: poolSize(confirm.usedBytes) })}
          confirm={t('Destroy dataset')}
          onConfirm={() => destroy.mutateAsync({ dataset: confirm.name }).then(() => fb.setNotice(t('Dataset {name} was destroyed', { name: confirm.name })))}
          onClose={() => setConfirm(null)}
        />
      )}
      <table className="w-full text-left text-[0.75rem]">
        <thead>
          <tr className="text-ink-2">
            <th className="py-[0.35rem] font-medium">{t('Dataset')}</th>
            <th className="w-[5rem] py-[0.35rem] font-medium">{t('Used')}</th>
            <th className="w-[7.5rem] py-[0.35rem] font-medium">{t('Limit')}</th>
            <th className="w-[6rem] py-[0.35rem] font-medium">{t('Compression')}</th>
            <th className="py-[0.35rem]" />
          </tr>
        </thead>
        <tbody>
          {p.datasets.map((d) => (
            <tr key={d.name} className="border-t border-white/5">
              <td className="max-w-[16rem] truncate py-[0.35rem] font-mono text-white" title={d.mounted ? t('Mounted at {mountPoint}', { mountPoint: d.mountPoint }) : t('Not mounted')}>
                {d.name}
              </td>
              <td className="py-[0.35rem] text-ink-2">{poolSize(d.usedBytes)}</td>
              <td className="py-[0.35rem] text-ink-2">
                {editing?.name === d.name ? (
                  <input aria-label={t('Size limit of {name} in GB', { name: d.name })} data-autofocus value={editing.limit} onChange={(e) => setEditing({ name: d.name, limit: e.target.value })} placeholder={t('GB, empty = none')} className={`${INPUT} w-[7rem]`} />
                ) : d.quotaBytes ? (
                  poolSize(d.quotaBytes)
                ) : (
                  t('None')
                )}
              </td>
              <td className="py-[0.35rem]">
                <select
                  aria-label={t('Compression of {name}', { name: d.name })}
                  value={d.compression}
                  disabled={update.isPending}
                  onChange={(e) => update.mutateAsync({ dataset: d.name, compression: e.target.value }).then(() => fb.setNotice(t('{name} now compresses with {value}', { name: d.name, value: e.target.value }))).catch(reportTo(fb.setError, t('The compression could not be changed')))}
                  className={`${SELECT} h-[1.55rem] text-[0.7rem]`}
                >
                  {[...new Set([d.compression, ...COMPRESSION])].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </td>
              <td className="py-[0.35rem] text-right">
                <span className="inline-flex gap-[0.4rem]">
                  {editing?.name === d.name ? (
                    <>
                      <Btn
                        size="xs"
                        variant="primary"
                        disabled={!limitOk(editing.limit) || update.isPending}
                        onClick={() =>
                          update
                            .mutateAsync({ dataset: d.name, quotaBytes: quota(editing.limit) })
                            .then(() => {
                              fb.setNotice(quota(editing.limit) ? t('{name} is limited to {limit} GB', { name: d.name, limit: editing.limit }) : t('{name} has no size limit', { name: d.name }));
                              setEditing(null);
                            })
                            .catch(reportTo(fb.setError, t('The limit could not be changed')))
                        }
                      >
                        {t('Save')}
                      </Btn>
                      <Btn size="xs" onClick={() => setEditing(null)}>
                        {t('Cancel')}
                      </Btn>
                    </>
                  ) : (
                    <>
                      <Btn size="xs" disabled={snapshot.isPending} onClick={() => snapshot.mutateAsync({ dataset: d.name }).then((r) => fb.setNotice(t('Snapshot {name} was taken', { name: r.name }))).catch(reportTo(fb.setError, t('The snapshot could not be taken')))}>
                        {t('Snapshot')}
                      </Btn>
                      <Btn size="xs" onClick={() => setEditing({ name: d.name, limit: d.quotaBytes ? String(+(d.quotaBytes / GB).toFixed(2)) : '' })}>
                        {t('Limit')}
                      </Btn>
                      {d.name !== p.name && (
                        <Btn size="xs" variant="danger" onClick={() => setConfirm(d)}>
                          {t('Destroy')}
                        </Btn>
                      )}
                    </>
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-[0.6rem] flex items-center gap-[0.5rem]">
        <select aria-label={t('Parent dataset')} value={parent} onChange={(e) => setParent(e.target.value)} className={`${SELECT} max-w-[14rem] font-mono`}>
          {p.datasets.map((d) => (
            <option key={d.name} value={d.name}>
              {d.name}/
            </option>
          ))}
        </select>
        <input aria-label={t('New dataset name')} value={name} onChange={(e) => setName(e.target.value.trim())} placeholder={t('new dataset, e.g. photos')} maxLength={61} className={`${INPUT} min-w-0 flex-1 font-mono`} />
        <input aria-label={t('Size limit in GB')} value={limit} onChange={(e) => setLimit(e.target.value)} placeholder={t('limit in GB (optional)')} className={`${INPUT} w-[10.5rem]`} />
        <Btn
          variant="primary"
          disabled={!NAME.test(name) || !limitOk(limit) || create.isPending}
          onClick={() =>
            create
              .mutateAsync({ parent, name, ...(quota(limit) && { quotaBytes: quota(limit) }) })
              .then((r) => {
                fb.setNotice(t('Dataset {name} was created', { name: r.name }));
                setName('');
                setLimit('');
              })
              .catch(reportTo(fb.setError, t('The dataset could not be created')))
          }
        >
          {create.isPending ? t('Creating…') : t('Create dataset')}
        </Btn>
      </div>
    </>
  );
}
