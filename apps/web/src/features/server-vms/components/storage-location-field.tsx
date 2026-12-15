// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePool } from '@servix/types';
import { useState } from 'react';
import { Field, SelectInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import { useCreateStoragePool } from '../api/actions/use-create-storage-pool';
import { size } from '../vm-format';
import { FolderPickerDialog } from './dialogs/folder-picker-dialog';

const FOLDER = '\0folder';

/** A name libvirt accepts for a folder ("/mnt/user/VM disks" → "VM-disks"), not used by another location. */
export function locationName(path: string, taken: string[]): string {
  const base =
    (path.split('/').filter(Boolean).pop() ?? '')
      .replace(/[^A-Za-z0-9_.-]+/g, '-')
      .replace(/^[^A-Za-z0-9]+/, '')
      .slice(0, 50) || 'storage';
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base}-${n}`;
  return name;
}

/**
 * Where VM disks and ISOs are kept: one of the folders already in use, or
 * another folder of the server, which becomes a storage location when chosen.
 */
export function StorageLocationField({
  pools,
  value,
  onChange,
  error,
}: {
  pools: StoragePool[];
  /** Name of the chosen location ('' = none yet). */
  value: string;
  onChange: (name: string) => void;
  error?: string;
}) {
  const create = useCreateStoragePool();
  const [picking, setPicking] = useState(false);
  const [failed, setFailed] = useState<string>();
  // A location made a moment ago, until the list from the server has it.
  const [added, setAdded] = useState<{ name: string; path: string }>();
  const shown = added && !pools.some((p) => p.name === added.name) ? added : undefined;

  async function use(path: string) {
    setPicking(false);
    setFailed(undefined);
    const known = pools.find((p) => p.path === path);
    if (known) return onChange(known.name);
    if (!/^\/[\w./-]+$/.test(path) || path.includes('..'))
      return setFailed(t('Folder names here take letters, digits, . _ and - only (no spaces).'));
    const name = locationName(
      path,
      pools.map((p) => p.name),
    );
    try {
      await create.mutateAsync({ name, path });
      setAdded({ name, path });
      onChange(name);
    } catch (err) {
      if (err instanceof Error && err.message !== 'Cancelled') setFailed(err.message);
    }
  }

  return (
    <>
      <Field label={t('Storage Location')} error={failed ?? error}>
        <SelectInput
          value={value}
          disabled={create.isPending}
          invalid={!!(failed ?? error)}
          onChange={(e) => (e.target.value === FOLDER ? setPicking(true) : onChange(e.target.value))}
        >
          {!value && <option value="">{t('Choose where to keep it…')}</option>}
          {pools.map((p) => (
            <option key={p.name} value={p.name}>
              {t('{name} — {v2} free', { name: p.path ?? p.name, v2: size(p.available) })}
            </option>
          ))}
          {shown && <option value={shown.name}>{shown.path}</option>}
          <option value={FOLDER}>{t('Choose a folder…')}</option>
        </SelectInput>
      </Field>
      {picking && (
        <FolderPickerDialog
          initial={pools.find((p) => p.name === value)?.path ?? undefined}
          onPick={(path) => void use(path)}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}
