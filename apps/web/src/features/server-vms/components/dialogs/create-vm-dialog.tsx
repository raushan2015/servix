// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePool, VmIso, VmNetwork, VmTemplate } from '@servix/types';
import { createVmSchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, firstErrors, SelectInput, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { ApiError } from '@/lib/api';
import { useCreateVm } from '../../api/actions/use-create-vm';
import { useDownloadIso } from '../../api/actions/use-download-iso';
import { StorageLocationField } from '../storage-location-field';
import { useVmCreateOptions, useVmNicSources, type VmVolume } from '../../api/queries';
import { isosFor, size } from '../../vm-format';
import { t as tr, tk } from '@/lib/i18n';
import { moreInput, NO_MORE, type MoreOptions } from './create-vm/more-options';
import { VmOptionSections } from './create-vm/vm-option-sections';

const GROUPS = [
  ['linux', tk('Linux')],
  ['windows', tk('Windows')],
  ['other', tk('Other systems')],
] as const;

export type CreateVmStart =
  | { source: 'template'; template?: string }
  | { source: 'iso'; isoPath?: string }
  | { source: 'import' };

/**
 * Create VM: from a template (sizes preset), an ISO, or by importing an existing disk.
 * Under the main fields, closed sections hold the rest (processor, machine, disks, graphics,
 * network cards, shared folders, PCI and USB devices); left alone, the server picks what fits.
 * Edit VM shows the same sections.
 */
export function CreateVmDialog({
  start,
  templates,
  isos,
  volumes,
  pools,
  networks,
  onClose,
}: {
  start: CreateVmStart;
  templates: VmTemplate[];
  isos: VmIso[];
  volumes: VmVolume[];
  pools: StoragePool[];
  networks: VmNetwork[];
  onClose: () => void;
}) {
  const create = useCreateVm();
  const download = useDownloadIso();
  const host = useVmCreateOptions().data;
  // A network card sits on a libvirt network or on a bridge of the server.
  const sources = useVmNicSources().data ?? networks.map((n) => ({ kind: 'network' as const, name: n.name, note: n.subnet }));
  const t0 =
    start.source === 'template'
      ? (templates.find((t) => t.key === start.template) ?? templates[0])
      : undefined;
  const pool0 = pools.find((p) => p.state === 'active')?.name ?? pools[0]?.name ?? '';
  const [f, setF] = useState({
    source: start.source,
    name: '',
    description: '',
    template: t0?.key ?? templates[0]?.key ?? '',
    isoPath: start.source === 'iso' ? (start.isoPath ?? isos[0]?.path ?? '') : '',
    importPath: '',
    vcpus: String(t0?.vcpus ?? 2),
    memoryMb: String(t0?.memoryMb ?? 2048),
    diskGb: String(t0?.diskGb ?? 20),
    pool: pool0,
    network: `network:${networks.find((n) => n.active)?.name ?? networks[0]?.name ?? 'default'}`,
    autostart: false,
    start: true,
    // A template Servix can install by itself is installed that way unless the person turns it off.
    unattended: true,
    password: '',
  });
  const [more, setAllMore] = useState<MoreOptions>(NO_MORE);
  const setMore = (patch: Partial<MoreOptions>) => setAllMore((m) => ({ ...m, ...patch }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string>();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((was) => ({ ...was, [k]: e.target.value }));

  const template = templates.find((t) => t.key === f.template);
  const templateIsos = template ? isosFor(template, isos) : [];
  const unattended = f.source === 'template' && !!template?.unattended && f.unattended;
  const disks = volumes.filter((v) => !v.name.toLowerCase().endsWith('.iso'));

  function pickTemplate(key: string) {
    const t = templates.find((x) => x.key === key);
    const iso = t && isosFor(t, isos)[0];
    setF({
      ...f,
      template: key,
      vcpus: String(t?.vcpus ?? f.vcpus),
      memoryMb: String(t?.memoryMb ?? f.memoryMb),
      diskGb: String(t?.diskGb ?? f.diskGb),
      isoPath: iso?.path ?? '',
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const iso = f.source === 'template' ? f.isoPath || templateIsos[0]?.path : f.isoPath;
    const [networkKind, ...networkName] = f.network.split(':');
    const { unattended: _u, password, ...main } = f;
    if (unattended && password.length < 8) return setErrors({ password: tr('At least 8 characters') });
    const parsed = createVmSchema.safeParse({
      ...main,
      ...moreInput(more),
      unattended: unattended ? { password } : undefined,
      network: networkName.join(':'),
      networkKind,
      description: f.description || (f.source === 'template' ? template?.description : undefined),
      template: f.source === 'template' ? f.template : undefined,
      isoPath: f.source === 'import' ? undefined : iso || undefined,
      importPath: f.source === 'import' ? f.importPath || undefined : undefined,
      vcpus: more.pinnedCpus.length || Number(f.vcpus),
      memoryMb: Number(f.memoryMb),
      diskGb: Number(f.diskGb),
    });
    if (!parsed.success) return setErrors(firstErrors(parsed.error.flatten().fieldErrors));
    try {
      await create.mutateAsync(parsed.data);
      onClose();
    } catch (err) {
      if (err instanceof Error && err.message === 'Cancelled') return;
      setErrors(
        err instanceof ApiError
          ? { ...firstErrors(err.fieldErrors), _: err.message }
          : { _: 'Could not create the VM' },
      );
    }
  }

  async function getIso() {
    if (!template) return;
    if (!f.pool) return setErrors({ pool: 'required' });
    try {
      await download.mutateAsync({ template: template.key, pool: f.pool });
      setNote(
        tr('Downloading the {name} ISO — progress shows at the bottom right. Create the VM once it has finished.', { name: template.name }),
      );
    } catch (err) {
      if (err instanceof Error && err.message !== 'Cancelled') setErrors({ _: err.message });
    }
  }

  const SOURCES = [
    ['template', 'From Template'],
    ['iso', 'From ISO'],
    ['import', 'Import disk'],
  ] as const;
  return (
    <Dialog
      title={f.source === 'import' ? tr('Import VM') : tr('Create Virtual Machine')}
      subtitle={tr('The VM runs on this server under libvirt/KVM. Its screen is served on VNC to localhost only.')}
      width="44rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {tr('Cancel')}
          </Button>
          <Button
            type="submit"
            form="create-vm"
            variant="solid"
            disabled={create.isPending}
            className="h-[2.3rem] px-[1.2rem]"
          >
            {create.isPending ? tr('Creating…') : unattended ? tr('Create & Install') : f.start ? tr('Create & Start') : tr('Create')}
          </Button>
        </>
      }
    >
      <div
        role="tablist"
        className="mb-[0.9rem] grid grid-cols-3 rounded-[0.4rem] border border-line"
      >
        {SOURCES.map(([id, l]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={f.source === id}
            onClick={() => setF({ ...f, source: id })}
            className={`h-[2rem] text-[0.8rem] ${f.source === id ? 'bg-brand/20 text-white shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink hover:bg-white/5'}`}
          >
            {l}
          </button>
        ))}
      </div>
      <form
        id="create-vm"
        onSubmit={onSubmit}
        className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.8rem] sm:grid-cols-2"
      >
        <Field label={tr('Name')} error={errors.name} required hint={tr('Letters, digits, . _ -')}>
          <TextInput
            data-autofocus
            value={f.name}
            onChange={set('name')}
            placeholder={tr('dev-server')}
            invalid={!!errors.name}
          />
        </Field>
        <Field label={tr('Description')} error={errors.description}>
          <TextInput
            value={f.description}
            onChange={set('description')}
            placeholder={
              f.source === 'template' && template ? template.description : tr('Development Environment')
            }
          />
        </Field>
        {f.source === 'template' && (
          <>
            <Field label={tr('Template')}>
              <SelectInput value={f.template} onChange={(e) => pickTemplate(e.target.value)}>
                {GROUPS.map(([group, label]) => (
                  <optgroup key={group} label={tr(label)}>
                    {templates
                      .filter((t) => t.group === group)
                      .map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </SelectInput>
            </Field>
            <Field label={tr('Install ISO')} error={errors.isoPath}>
              <SelectInput
                value={f.isoPath || templateIsos[0]?.path || ''}
                onChange={set('isoPath')}
                invalid={!!errors.isoPath}
              >
                <option value="">{isos.length ? tr('Choose an ISO…') : tr('No ISOs on the server')}</option>
                {isos.map((i) => (
                  <option key={i.path} value={i.path}>
                    {i.name} ({i.pool})
                  </option>
                ))}
              </SelectInput>
            </Field>
            {template?.unattended && (
              <div className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.6rem] rounded-[0.4rem] border border-line bg-panel-2/50 px-[0.7rem] py-[0.6rem] sm:col-span-2 sm:grid-cols-2">
                <span className="flex flex-nowrap items-center gap-[0.6rem] text-[0.82rem] text-ink">
                  <Toggle label={tr('Install by itself')} checked={f.unattended} onChange={(v) => setF({ ...f, unattended: v })} />
                  <span>
                    {tr('Install by itself')}
                    <span className="block text-[0.72rem] text-ink-2">
                      {f.unattended ? tr('The VM comes up installed and ready to sign in: nobody walks through the installer.') : tr('The VM starts from the ISO and you walk through its installer.')}
                    </span>
                  </span>
                </span>
                {f.unattended && (
                  <Field label={tr('Password for root')} error={errors.password ?? errors.unattended} required hint={template.osFamily === 'ubuntu' ? tr('Also for the user "ubuntu". Both sign in on the screen and over SSH.') : tr('root signs in on the screen and over SSH.')}>
                    <TextInput type="password" autoComplete="new-password" value={f.password} onChange={set('password')} invalid={!!(errors.password ?? errors.unattended)} />
                  </Field>
                )}
              </div>
            )}
            {template && !templateIsos.length && unattended && template.isoUrl && (
              <p className="sm:col-span-2 text-[0.76rem] text-ink-2">{tr('The {name} ISO isn’t on the server yet: it is downloaded first, into the storage location chosen below.', { name: template.name })}</p>
            )}
            {template && !templateIsos.length && !(unattended && template.isoUrl) && (
              <p className="sm:col-span-2 rounded-[0.4rem] border border-amber/30 bg-amber/10 px-[0.7rem] py-[0.5rem] text-[0.76rem] text-amber">
                {template.isoUrl ? (
                  <>
                    {tr('The')} {template.name} {tr('ISO isn’t on the server yet.')}{' '}
                    <button
                      type="button"
                      onClick={getIso}
                      disabled={download.isPending}
                      className="underline"
                    >
                      {download.isPending ? tr('Starting download…') : tr('Download it')}
                    </button>
                  </>
                ) : (
                  <>
                    {tr('{name} has no public download — get the ISO from the vendor and put it in a storage location folder, then refresh that location.', { name: template.name })}
                  </>
                )}
              </p>
            )}
          </>
        )}
        {f.source === 'iso' && (
          <div className="sm:col-span-2">
            <Field label={tr('Install ISO')} error={errors.isoPath} required>
              <SelectInput value={f.isoPath} onChange={set('isoPath')} invalid={!!errors.isoPath}>
                <option value="">{tr('Choose an ISO…')}</option>
                {isos.map((i) => (
                  <option key={i.path} value={i.path}>
                    {i.name} — {i.pool}, {size(i.size)}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </div>
        )}
        {f.source === 'import' && (
          <div className="sm:col-span-2">
            <Field
              label={tr('Existing disk image')}
              error={errors.isoPath ?? errors.importPath}
              required
              hint={tr('Boots this disk as-is (no new disk is created).')}
            >
              <SelectInput value={f.importPath} onChange={set('importPath')}>
                <option value="">{tr('Choose a disk…')}</option>
                {disks.map((d) => (
                  <option key={d.path} value={d.path}>
                    {d.name} — {d.pool}, {size(d.capacity)}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </div>
        )}
        <div className="grid grid-cols-3 gap-x-[0.8rem] sm:col-span-2 sm:gap-x-[1rem]">
          <Field label={'vCPUs'} error={errors.vcpus}>
            <TextInput
              type="number"
              min={1}
              max={128}
              value={more.pinnedCpus.length ? String(more.pinnedCpus.length) : f.vcpus}
              onChange={set('vcpus')}
              disabled={more.pinnedCpus.length > 0}
            />
          </Field>
          <Field label={tr('Memory (MB)')} error={errors.memoryMb}>
            <TextInput
              type="number"
              min={256}
              step={256}
              value={f.memoryMb}
              onChange={set('memoryMb')}
            />
          </Field>
          <Field label={tr('Disk (GB)')} error={errors.diskGb}>
            <TextInput
              type="number"
              min={1}
              value={f.diskGb}
              onChange={set('diskGb')}
              disabled={f.source === 'import'}
            />
          </Field>
        </div>
        <StorageLocationField
          pools={pools}
          value={f.pool}
          onChange={(pool) => setF((was) => ({ ...was, pool }))}
          error={errors.pool && tr('Choose where the VM’s disk is kept.')}
        />
        <Field label={tr('Network')} error={errors.network}>
          <SelectInput value={f.network} onChange={set('network')}>
            {sources.map((n) => (
              <option key={`${n.kind}:${n.name}`} value={`${n.kind}:${n.name}`}>
                {n.name} {n.note ? `(${n.note})` : ''}
              </option>
            ))}
          </SelectInput>
        </Field>
        <VmOptionSections
          m={more}
          set={setMore}
          host={host}
          errors={errors}
          memoryMb={f.memoryMb}
          vcpus={more.pinnedCpus.length || Number(f.vcpus) || 1}
          family={f.source === 'template' ? template?.osFamily : undefined}
          pools={pools}
          isos={isos}
          volumes={volumes}
          sources={sources}
        />
        <div className="flex items-center gap-x-[2rem] gap-y-[0.6rem] text-[0.82rem] text-ink sm:col-span-2">
          <span className="flex flex-nowrap items-center gap-[0.6rem]">
            <Toggle
              label={tr('Start now')}
              checked={f.start}
              onChange={(v) => setF({ ...f, start: v })}
            />{' '}
            {tr('Start after creating')}
          </span>
          <span className="flex flex-nowrap items-center gap-[0.6rem]">
            <Toggle
              label={tr('Autostart')}
              checked={f.autostart}
              onChange={(v) => setF({ ...f, autostart: v })}
            />{' '}
            {tr('Start with the server')}
          </span>
        </div>
        {note && <p className="sm:col-span-2 text-[0.78rem] text-brand-2">{note}</p>}
        {errors._ && (
          <p className="sm:col-span-2 text-[0.8rem] whitespace-pre-wrap text-red">{errors._}</p>
        )}
      </form>
    </Dialog>
  );
}
