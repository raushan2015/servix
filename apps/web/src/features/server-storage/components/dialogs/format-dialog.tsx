// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useFormatStorage } from '../../api/actions/use-format-storage';
import { FormDialog } from '@/components/form/form-dialog';
import { t, tk } from '@/lib/i18n';

const FS = [
  ['ext4', tk('ext4 — Linux (recommended)')],
  ['xfs', 'XFS'],
  ['btrfs', tk('Btrfs')],
  ['exfat', tk('exFAT — Windows & macOS')],
  ['ntfs', tk('NTFS — Windows')],
  ['vfat', 'FAT32'],
] as const;

/** Format a partition — or a whole drive (new GPT, one partition) — after typing its path. */
export function FormatDialog({ device, whole, description, onClose }: { device: string; whole: boolean; description: string; onClose: () => void }) {
  const format = useFormatStorage();
  const [fsType, setFsType] = useState<(typeof FS)[number][0]>(whole ? 'exfat' : 'ext4');
  const [label, setLabel] = useState('');
  const [typed, setTyped] = useState('');
  return (
    <FormDialog id="format-storage" title={t('Format {device}', { device })} subtitle={description} submit={t('Format')} danger disabled={typed !== device} onSubmit={() => format.mutateAsync({ device, fsType, label })} onClose={onClose}>
      <p className="rounded-[0.4rem] border border-red/30 bg-red/10 px-[0.7rem] py-[0.5rem] text-[0.82rem] text-red">
        {whole ? t('Every partition and all data on this drive are erased.') : t('All data on this partition is erased.')} {t('This cannot be undone.')}
      </p>
      <Field label={t('File system')}>
        <SelectInput value={fsType} onChange={(e) => setFsType(e.target.value as typeof fsType)}>
          {FS.map(([v, l]) => (
            <option key={v} value={v}>
              {t(l)}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label={t('Label (optional)')}>
        <TextInput value={label} maxLength={32} onChange={(e) => setLabel(e.target.value)} placeholder={t('data')} />
      </Field>
      <Field label={t('Type {device} to confirm', { device })}>
        <TextInput data-autofocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={device} autoComplete="off" spellCheck={false} />
      </Field>
    </FormDialog>
  );
}
