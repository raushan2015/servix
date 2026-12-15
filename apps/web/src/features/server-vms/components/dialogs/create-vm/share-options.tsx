// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import { AddRowButton } from './add-row-button';
import { ItemRow } from './item-row';
import type { MoreOptions } from './more-options';

type Share = MoreOptions['shares'][number];

/** Folders of this server the VM can mount. */
export function ShareOptions({
  m,
  set,
  virtiofs,
  error,
}: {
  m: MoreOptions;
  set: (patch: Partial<MoreOptions>) => void;
  /** virtiofsd is installed on the server (undefined while unknown). */
  virtiofs: boolean | undefined;
  error?: string;
}) {
  const change = (i: number, patch: Partial<Share>) => set({ shares: m.shares.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <>
      {m.shares.map((s, i) => (
        <ItemRow key={i} title={s.path || t('Shared folder {n}', { n: i + 1 })} removeLabel={t('Remove this shared folder')} onRemove={() => set({ shares: m.shares.filter((_, j) => j !== i) })}>
          <Field label={t('Share mode')} hint={virtiofs === false ? t('virtiofs mode needs virtiofsd on this server.') : undefined}>
            <SelectInput value={s.mode} onChange={(e) => change(i, { mode: e.target.value as Share['mode'] })}>
              <option value="9p">{t('9p mode')}</option>
              <option value="virtiofs" disabled={virtiofs === false}>
                {t('virtiofs mode')}
              </option>
            </SelectInput>
          </Field>
          <Field label={t('Mount tag')} hint={t('The name the folder has inside the VM.')}>
            <TextInput value={s.tag} placeholder={t('e.g. shares')} onChange={(e) => change(i, { tag: e.target.value })} invalid={!!error} />
          </Field>
          <div className="sm:col-span-2">
            <Field label={t('Source path')} hint={t('A folder of this server. Inside a Linux VM: mount -t 9p -o trans=virtio <tag> /mnt (virtiofs: mount -t virtiofs <tag> /mnt).')}>
              <TextInput value={s.path} placeholder={t('e.g. /mnt/user/…')} onChange={(e) => change(i, { path: e.target.value })} invalid={!!error} />
            </Field>
          </div>
        </ItemRow>
      ))}
      <AddRowButton
        label={t('Add a shared folder')}
        disabled={m.shares.length >= 8}
        onClick={() => set({ shares: [...m.shares, { mode: virtiofs ? 'virtiofs' : '9p', path: '', tag: m.shares.length ? `share${m.shares.length + 1}` : 'shares' }] })}
      />
      {error && <span className="block text-[0.72rem] text-red sm:col-span-2">{error}</span>}
    </>
  );
}
