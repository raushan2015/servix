// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePartition } from '@servix/types';
import { useState } from 'react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useMountPartition } from '../../api/actions/use-mount-partition';
import { bytes, fsLabel } from '../../storage-format';
import { FormDialog } from '@/components/form/form-dialog';
import { t } from '@/lib/i18n';

const suggest = (p?: StoragePartition) => (p ? `/mnt/disks/${(p.label || p.name).replace(/[^A-Za-z0-9._-]/g, '_')}` : '');

/** Mount one of the unmounted filesystems under /mnt, /media or /srv. */
export function MountDialog({ candidates, initial, onClose }: { candidates: StoragePartition[]; initial?: string; onClose: () => void }) {
  const mount = useMountPartition();
  const [device, setDevice] = useState(initial && candidates.some((c) => c.path === initial) ? initial : (candidates[0]?.path ?? ''));
  const part = candidates.find((c) => c.path === device);
  const [mountPoint, setMountPoint] = useState<string | null>(null);
  const [persist, setPersist] = useState(true);
  const [readOnly, setReadOnly] = useState(false);
  const mp = mountPoint ?? suggest(part);
  return (
    <FormDialog id="mount-drive" title={t('Mount Drive')} subtitle={t('Makes the filesystem available on the server.')} submit={t('Mount')} disabled={!part} onSubmit={() => mount.mutateAsync({ device, mountPoint: mp, persist, readOnly })} onClose={onClose}>
      {candidates.length ? (
        <>
          <Field label={t('Partition')}>
            <SelectInput value={device} onChange={(e) => setDevice(e.target.value)}>
              {candidates.map((c) => (
                <option key={c.path} value={c.path}>
                  {c.path} — {fsLabel(c.fsType)}, {bytes(c.sizeBytes)}
                  {c.label ? ` (${c.label})` : ''}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label={t('Mount point')} hint={t('Under /mnt, /media or /srv. The folder is created if needed.')}>
            <TextInput data-autofocus value={mp} onChange={(e) => setMountPoint(e.target.value)} placeholder={t('/mnt/disks/data')} />
          </Field>
          <label className="flex items-center gap-[0.5rem] text-[0.84rem] text-ink">
            <input type="checkbox" checked={persist} onChange={(e) => setPersist(e.target.checked)} /> {t('Mount again at every boot (adds an /etc/fstab line)')}
          </label>
          <label className="flex items-center gap-[0.5rem] text-[0.84rem] text-ink">
            <input type="checkbox" checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} /> {t('Read-only')}
          </label>
        </>
      ) : (
        <p className="text-[0.84rem] text-ink-2">{t('Every filesystem is already mounted. Create or format a partition first.')}</p>
      )}
    </FormDialog>
  );
}
