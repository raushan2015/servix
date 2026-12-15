// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePool, VmConfig, VmCreateOptions, VmIso, VmNicSource } from '@servix/types';
import { editVmSchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, firstErrors, SelectInput, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { ApiError } from '@/lib/api';
import { t } from '@/lib/i18n';
import { useEditVm } from '../../../api/actions/use-edit-vm';
import type { VmVolume } from '../../../api/queries';
import { size } from '../../../vm-format';
import { moreFromConfig, moreInput, type MoreOptions } from '../create-vm/more-options';
import { VmOptionSections } from '../create-vm/vm-option-sections';

const GiB = 1024 ** 3;

/**
 * Edit VM: the fields and sections of Create VM, filled with what the VM has. Saving writes the VM's
 * definition anew; what the form has no field for stays. A running VM takes it at its next full shutdown and start.
 */
export function EditVmForm({
  config: c,
  host,
  sources,
  isos,
  volumes,
  pools,
  onClose,
}: {
  config: VmConfig;
  host: VmCreateOptions | undefined;
  sources: VmNicSource[];
  isos: VmIso[];
  volumes: VmVolume[];
  pools: StoragePool[];
  onClose: () => void;
}) {
  const edit = useEditVm();
  const first = c.disks[0];
  const shownGb = first?.capacity ? Math.ceil(first.capacity / GiB) : null;
  const [f, setF] = useState({
    name: c.name,
    description: c.description,
    isoPath: c.cdroms[0] ?? '',
    vcpus: String(c.vcpus),
    memoryMb: String(c.memoryMb),
    diskGb: shownGb ? String(shownGb) : '',
    network: c.nics[0] ? `${c.nics[0].kind}:${c.nics[0].source}` : '',
    autostart: c.autostart,
  });
  const [more, setAllMore] = useState<MoreOptions>(() => moreFromConfig(c));
  const setMore = (patch: Partial<MoreOptions>) => setAllMore((m) => ({ ...m, ...patch }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((was) => ({ ...was, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const [networkKind, ...networkName] = f.network.split(':');
    const parsed = editVmSchema.safeParse({
      ...moreInput(more),
      name: c.name,
      newName: f.name.trim() !== c.name ? f.name.trim() : undefined,
      description: f.description,
      isoPath: f.isoPath || undefined,
      vcpus: more.pinnedCpus.length || Number(f.vcpus),
      memoryMb: Number(f.memoryMb),
      diskGb: first && f.diskGb ? Number(f.diskGb) : undefined,
      network: f.network ? networkName.join(':') : undefined,
      networkKind: f.network ? networkKind : undefined,
      nicModel: f.network ? moreInput(more).nicModel : undefined,
      mac: f.network ? moreInput(more).mac : undefined,
      autostart: f.autostart,
    });
    if (!parsed.success) return setErrors(firstErrors(parsed.error.flatten().fieldErrors));
    try {
      await edit.mutateAsync(parsed.data);
      onClose();
    } catch (err) {
      if (err instanceof Error && err.message === 'Cancelled') return;
      setErrors(err instanceof ApiError ? { ...firstErrors(err.fieldErrors), _: err.message } : { _: t('Could not save the VM') });
    }
  }

  return (
    <Dialog
      title={t('Edit {name}', { name: c.name })}
      subtitle={t('The same settings as when a VM is created. What the VM has and this form has no field for stays as it is.')}
      width="44rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="edit-vm" variant="solid" disabled={edit.isPending} className="h-[2.3rem] px-[1.2rem]">
            {edit.isPending ? t('Saving…') : t('Save changes')}
          </Button>
        </>
      }
    >
      {c.running && (
        <p className="mb-[0.9rem] rounded-[0.4rem] border border-amber/30 bg-amber/10 px-[0.7rem] py-[0.5rem] text-[0.76rem] text-amber">
          {t('The VM is running: what you save takes effect after its next full shutdown and start (a restart from inside is not enough).')}
        </p>
      )}
      <form id="edit-vm" onSubmit={onSubmit} className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.8rem] sm:grid-cols-2">
        <Field label={t('Name')} error={errors.newName ?? errors.name} required hint={c.running ? t('Shut the VM down to give it another name.') : t('Letters, digits, . _ -')}>
          <TextInput data-autofocus value={f.name} onChange={set('name')} disabled={c.running} invalid={!!(errors.newName ?? errors.name)} />
        </Field>
        <Field label={t('Description')} error={errors.description}>
          <TextInput value={f.description} maxLength={200} onChange={set('description')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label={t('CD drive')} error={errors.isoPath} hint={t('The ISO in the VM’s CD drive. The start order under “Machine and start” says whether the VM starts from it.')}>
            <SelectInput value={f.isoPath} onChange={set('isoPath')} invalid={!!errors.isoPath}>
              <option value="">{t('Empty')}</option>
              {f.isoPath && !isos.some((i) => i.path === f.isoPath) && <option value={f.isoPath}>{f.isoPath}</option>}
              {isos.map((i) => (
                <option key={i.path} value={i.path}>
                  {i.name} — {i.pool}, {size(i.size)}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-x-[0.8rem] sm:col-span-2 sm:gap-x-[1rem]">
          <Field label={'vCPUs'} error={errors.vcpus}>
            <TextInput type="number" min={1} max={128} value={more.pinnedCpus.length ? String(more.pinnedCpus.length) : f.vcpus} onChange={set('vcpus')} disabled={more.pinnedCpus.length > 0} />
          </Field>
          <Field label={t('Memory (MB)')} error={errors.memoryMb}>
            <TextInput type="number" min={256} step={256} value={f.memoryMb} onChange={set('memoryMb')} />
          </Field>
          <Field label={t('Disk (GB)')} error={errors.diskGb} hint={first ? t('Larger grows it; a disk is never made smaller.') : undefined}>
            <TextInput type="number" min={shownGb ?? 1} value={f.diskGb} onChange={set('diskGb')} disabled={!first} />
          </Field>
        </div>
        <Field label={t('Disk file')} hint={first?.kind === 'device' ? t('A whole drive of this server.') : undefined}>
          <TextInput value={first?.path ?? t('No disk')} disabled readOnly className="font-mono text-[0.76rem]" />
        </Field>
        <Field label={t('Network')} error={errors.network}>
          <SelectInput value={f.network} onChange={set('network')}>
            <option value="">{t('No network card')}</option>
            {f.network && !sources.some((n) => `${n.kind}:${n.name}` === f.network) && <option value={f.network}>{f.network.split(':').slice(1).join(':')}</option>}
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
          family={undefined}
          pools={pools}
          isos={isos}
          volumes={volumes}
          sources={sources}
        />
        <div className="flex items-center gap-[0.6rem] text-[0.82rem] text-ink sm:col-span-2">
          <Toggle label={t('Autostart')} checked={f.autostart} onChange={(v) => setF({ ...f, autostart: v })} /> {t('Start with the server')}
        </div>
        {errors._ && <p className="text-[0.8rem] whitespace-pre-wrap text-red sm:col-span-2">{errors._}</p>}
      </form>
    </Dialog>
  );
}
