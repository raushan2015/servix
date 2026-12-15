// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePool, VmCreateOptions, VmDiskBus, VmDiskCache, VmIso } from '@servix/types';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { t, tk } from '@/lib/i18n';
import type { VmVolume } from '../../../api/queries';
import { size } from '../../../vm-format';
import { AddRowButton } from './add-row-button';
import { ItemRow } from './item-row';
import type { ExtraDiskForm, MoreOptions } from './more-options';

const BUSES: [VmDiskBus, string][] = [
  ['virtio', tk('VirtIO (fastest; Linux, and Windows with drivers)')],
  ['sata', tk('SATA (works in every system)')],
  ['scsi', tk('SCSI (virtio-scsi; TRIM, many disks)')],
  ['usb', tk('USB')],
  ['ide', tk('IDE (i440fx only; very old systems)')],
];
const CACHES: [VmDiskCache, string][] = [
  ['default', tk('Automatic')],
  ['none', tk('None (safe, fast on SSDs)')],
  ['writeback', tk('Write back (fastest, needs a UPS)')],
  ['writethrough', tk('Write through (safest)')],
  ['directsync', tk('Direct sync')],
  ['unsafe', tk('Unsafe (throwaway VMs only)')],
];

const busOptions = () =>
  BUSES.map(([v, l]) => (
    <option key={v} value={v}>
      {t(l)}
    </option>
  ));
const cacheOptions = () =>
  CACHES.map(([v, l]) => (
    <option key={v} value={v}>
      {t(l)}
    </option>
  ));

/** Bus and cache of the disk the VM starts from, the disks beside it (new, an existing file, a whole drive of the server) and a second CD drive. */
export function DiskOptions({
  m,
  set,
  host,
  pools,
  isos,
  volumes,
  errors,
}: {
  m: MoreOptions;
  set: (patch: Partial<MoreOptions>) => void;
  host: VmCreateOptions | undefined;
  pools: StoragePool[];
  isos: VmIso[];
  volumes: VmVolume[];
  errors: Record<string, string>;
}) {
  const files = volumes.filter((v) => !v.name.toLowerCase().endsWith('.iso'));
  const pool0 = pools.find((p) => p.state === 'active')?.name ?? pools[0]?.name ?? 'default';
  const change = (i: number, patch: Partial<ExtraDiskForm>) => set({ extraDisks: m.extraDisks.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const taken = new Set(m.extraDisks.map((d) => d.path));
  return (
    <>
      <Field label={t('Disk bus')} error={errors.diskBus} hint={t('Of the disk the VM starts from. Automatic: SATA for Windows (it has no VirtIO driver while installing), VirtIO for the rest.')}>
        <SelectInput value={m.diskBus} onChange={(e) => set({ diskBus: e.target.value as MoreOptions['diskBus'] })}>
          <option value="">{t('Automatic')}</option>
          {busOptions()}
        </SelectInput>
      </Field>
      <Field label={t('Disk cache')} error={errors.diskCache}>
        <SelectInput value={m.diskCache} onChange={(e) => set({ diskCache: e.target.value as VmDiskCache })}>
          {cacheOptions()}
        </SelectInput>
      </Field>
      {m.extraDisks.map((d, i) => (
        <ItemRow
          key={d.target ?? `new-${i}`}
          title={d.target ? `${d.target} — ${d.path}${d.capacity ? ` (${size(d.capacity)})` : ''}` : t('Disk {n}', { n: i + 2 })}
          removeLabel={d.target ? t('Detach {name}', { name: d.target }) : t('Remove this disk')}
          onRemove={() => set({ extraDisks: m.extraDisks.filter((_, j) => j !== i) })}
        >
          {!d.target && (
            <Field label={t('Disk')}>
              <SelectInput value={d.source} onChange={(e) => change(i, { source: e.target.value as ExtraDiskForm['source'], path: '' })}>
                <option value="new">{t('A new disk')}</option>
                <option value="file">{t('A disk file that is there already')}</option>
                <option value="device">{t('A whole drive of this server')}</option>
              </SelectInput>
            </Field>
          )}
          {!d.target && d.source === 'new' && (
            <span className="grid grid-cols-2 gap-[0.5rem]">
              <Field label={t('Size (GB)')}>
                <TextInput type="number" min={1} value={d.sizeGb} onChange={(e) => change(i, { sizeGb: e.target.value })} />
              </Field>
              <Field label={t('Storage location')}>
                <SelectInput value={d.pool || pool0} onChange={(e) => change(i, { pool: e.target.value })}>
                  {pools.map((p) => (
                    <option key={p.name} value={p.name} disabled={p.state !== 'active'}>
                      {p.name}
                    </option>
                  ))}
                </SelectInput>
              </Field>
            </span>
          )}
          {!d.target && d.source === 'file' && (
            <Field label={t('Disk file')}>
              <SelectInput value={d.path} onChange={(e) => change(i, { path: e.target.value })}>
                <option value="">{files.length ? t('Choose a disk…') : t('No disk files in the storage locations')}</option>
                {files.map((v) => (
                  <option key={v.path} value={v.path} disabled={taken.has(v.path) && v.path !== d.path}>
                    {v.name} — {v.pool}, {size(v.capacity)}
                  </option>
                ))}
              </SelectInput>
            </Field>
          )}
          {!d.target && d.source === 'device' && (
            <Field label={t('Drive')} hint={t('The VM gets the whole drive; this server must not use it while the VM runs.')}>
              <SelectInput value={d.path} onChange={(e) => change(i, { path: e.target.value })}>
                <option value="">{host?.drives.length ? t('Choose a drive…') : t('No drives found')}</option>
                {(host?.drives ?? []).map((v) => (
                  <option key={v.path} value={v.path} disabled={v.inUse || (taken.has(v.path) && v.path !== d.path)}>
                    {v.name} — {size(v.size)}
                    {v.inUse ? ` (${t('in use by this server')})` : ''}
                  </option>
                ))}
              </SelectInput>
            </Field>
          )}
          <span className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.6rem] sm:col-span-2 sm:grid-cols-2">
            <Field label={t('Bus')}>
              <SelectInput value={d.bus} onChange={(e) => change(i, { bus: e.target.value as VmDiskBus })}>
                {busOptions()}
              </SelectInput>
            </Field>
            <Field label={t('Cache')}>
              <SelectInput value={d.cache} onChange={(e) => change(i, { cache: e.target.value as VmDiskCache })}>
                {cacheOptions()}
              </SelectInput>
            </Field>
          </span>
        </ItemRow>
      ))}
      <AddRowButton
        label={t('Add a disk')}
        disabled={m.extraDisks.length >= 12}
        onClick={() => set({ extraDisks: [...m.extraDisks, { source: 'new', sizeGb: '20', pool: pool0, path: '', bus: 'virtio', cache: 'default' }] })}
      />
      {(errors.extraDisks || m.extraDisks.some((d) => d.target)) && (
        <span className={`block text-[0.72rem] sm:col-span-2 ${errors.extraDisks ? 'text-red' : 'text-muted'}`}>
          {errors.extraDisks ?? t('A disk taken out here is detached from the VM; its file stays in its storage location.')}
        </span>
      )}
      <div className="sm:col-span-2">
        <Field label={t('Second CD drive')} error={errors.driversIsoPath} hint={t('For drivers, such as the VirtIO drivers (virtio-win) a Windows installer needs to see a VirtIO disk.')}>
          <SelectInput value={m.driversIsoPath} onChange={(e) => set({ driversIsoPath: e.target.value })}>
            <option value="">{t('None')}</option>
            {isos.map((iso) => (
              <option key={iso.path} value={iso.path}>
                {iso.name} — {iso.pool}, {size(iso.size)}
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
    </>
  );
}
