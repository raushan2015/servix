// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { LvmGroup } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useCreateLvmVolume } from '../api/actions/use-create-lvm-volume';
import { INPUT, SELECT, poolSize, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { t } from '@/lib/i18n';

const GB = 1024 ** 3;
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.+-]{0,60}$/;
type Fs = 'ext4' | 'xfs' | 'btrfs' | '';

/** Cut a new logical volume from a group's free space. */
export function LvmVolumeCreate({ group: g }: { group: LvmGroup }) {
  const fb = useFeedback();
  const create = useCreateLvmVolume();
  const [name, setName] = useState('');
  const [gb, setGb] = useState('');
  const [fs, setFs] = useState<Fs>('ext4');
  const bytes = gb.trim() === '' ? null : Math.round(Number(gb) * GB);
  const sizeOk = bytes === null || (Number.isFinite(bytes) && bytes >= 4 * 1024 * 1024 && bytes <= g.freeBytes);
  const none = g.freeBytes < 4 * 1024 * 1024;

  return (
    <div className="mt-[0.6rem] flex items-center gap-[0.5rem]">
      <input aria-label={t('New volume name')} value={name} onChange={(e) => setName(e.target.value.trim())} placeholder={none ? t('No free space in the group') : t('new volume, e.g. data')} disabled={none} maxLength={61} className={`${INPUT} min-w-0 flex-1 font-mono`} />
      <input aria-label={t('Size in GB')} value={gb} onChange={(e) => setGb(e.target.value)} placeholder={t('GB (empty = all {v1})', { v1: poolSize(g.freeBytes) })} disabled={none} className={`${INPUT} w-[12rem] max-lg:max-w-full`} />
      <select aria-label={t('File system')} value={fs} onChange={(e) => setFs(e.target.value as Fs)} disabled={none} className={SELECT}>
        <option value="ext4">{t('ext4, mounted at /mnt/')}{name || '…'}</option>
        <option value="xfs">{t('XFS, mounted at /mnt/')}{name || '…'}</option>
        <option value="btrfs">{t('Btrfs, mounted at /mnt/')}{name || '…'}</option>
        <option value="">{t('No file system (for a VM or swap)')}</option>
      </select>
      <Btn
        variant="primary"
        disabled={none || !NAME.test(name) || g.volumes.some((v) => v.name === name) || !sizeOk || create.isPending}
        onClick={() =>
          create
            .mutateAsync({ group: g.name, name, sizeBytes: bytes, fsType: fs || null })
            .then((r) => {
              fb.setNotice(r.mountPoint ? t('Volume {name} was created and is mounted at {mountPoint}', { name, mountPoint: r.mountPoint }) : t('Volume {name} was created at {path}', { name, path: r.path }));
              setName('');
              setGb('');
            })
            .catch(reportTo(fb.setError, t('The volume could not be created')))
        }
      >
        {create.isPending ? t('Creating…') : t('Create volume')}
      </Btn>
    </div>
  );
}
