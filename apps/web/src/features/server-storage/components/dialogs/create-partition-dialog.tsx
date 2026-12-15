// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StorageDrive } from '@servix/types';
import { useState } from 'react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useCreatePartition } from '../../api/actions/use-create-partition';
import { bytes, driveTitle } from '../../storage-format';
import { FormDialog } from '@/components/form/form-dialog';
import { t, tk } from '@/lib/i18n';

const FS = [
  ['ext4', tk('ext4 — Linux (recommended)')],
  ['xfs', tk('XFS — large files')],
  ['btrfs', tk('Btrfs — snapshots')],
  ['exfat', tk('exFAT — Windows & macOS')],
  ['ntfs', tk('NTFS — Windows')],
  ['vfat', tk('FAT32 — compatibility')],
] as const;

/** New partition in the largest free gap of a drive, optionally formatted right away. */
export function CreatePartitionDialog({ drives, initial, onClose }: { drives: StorageDrive[]; initial?: string; onClose: () => void }) {
  const create = useCreatePartition();
  const usable = drives.filter((d) => !d.system && !d.wholeDiskFs && (!d.partitionTable || d.free.length));
  const [disk, setDisk] = useState(usable.some((d) => d.path === initial) ? initial! : (usable[0]?.path ?? ''));
  const drive = usable.find((d) => d.path === disk);
  const gap = drive ? (drive.partitionTable ? Math.max(...drive.free.map((f) => f.sizeBytes)) : drive.sizeBytes - 2 * 1024 * 1024) : 0;
  const [size, setSize] = useState('');
  const [fsType, setFsType] = useState<string>('ext4');
  const [label, setLabel] = useState('');
  const gb = Number(size);
  const tooBig = size !== '' && (!(gb > 0) || gb * 1e9 > gap);
  return (
    <FormDialog
      id="create-partition"
      title={t('Create Partition')}
      subtitle={drive && !drive.partitionTable ? t('The drive has no partition table — a GPT table is created first.') : t('Uses the largest unallocated gap on the drive.')}
      submit={t('Create')}
      disabled={!drive || tooBig}
      onSubmit={() => create.mutateAsync({ disk, sizeMiB: size ? Math.floor((gb * 1e9) / 1048576) : null, fsType: fsType ? (fsType as 'ext4') : null, label })}
      onClose={onClose}
    >
      {usable.length ? (
        <>
          <Field label={t('Drive')}>
            <SelectInput value={disk} onChange={(e) => setDisk(e.target.value)}>
              {usable.map((d) => (
                <option key={d.path} value={d.path}>
                  {d.path} — {driveTitle(d)} ({bytes(d.sizeBytes)})
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label={t('Size (GB)')} error={tooBig ? `At most ${bytes(gap)} is free` : undefined} hint={t('Leave empty to use all {v1} free.', { v1: bytes(gap) })}>
            <TextInput data-autofocus inputMode="decimal" value={size} onChange={(e) => setSize(e.target.value.replace(/[^\d.]/g, ''))} placeholder={`${Math.floor(gap / 1e9)}`} invalid={tooBig} />
          </Field>
          <Field label={t('File system')}>
            <SelectInput value={fsType} onChange={(e) => setFsType(e.target.value)}>
              {FS.map(([v, l]) => (
                <option key={v} value={v}>
                  {t(l)}
                </option>
              ))}
              <option value="">{t('None — leave unformatted')}</option>
            </SelectInput>
          </Field>
          {fsType && (
            <Field label={t('Label (optional)')}>
              <TextInput value={label} maxLength={32} onChange={(e) => setLabel(e.target.value)} placeholder={t('data')} />
            </Field>
          )}
        </>
      ) : (
        <p className="text-[0.84rem] text-ink-2">{t('No drive has unallocated space. Drives that hold the running system are never changed here.')}</p>
      )}
    </FormDialog>
  );
}
