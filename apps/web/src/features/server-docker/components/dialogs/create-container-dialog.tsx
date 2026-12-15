// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetworkItem } from '@servix/types';
import { createContainerSchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, firstErrors, TextInput } from '@/components/form/fields';
import { OptionsSection } from '@/components/form/options-section';
import { ApiError } from '@/lib/api';
import { useCreateContainer } from '../../api/actions/use-create-container';
import { useDockerCreateOptions } from '../../api/queries';
import { BaseOptions, lines, type ContainerBaseForm } from './create-container/base-options';
import { EXTRA_SECTIONS, extrasInput, NO_EXTRAS, type ContainerExtrasForm } from './create-container/container-extras';
import { DeviceOptions } from './create-container/device-options';
import { MoreOptions } from './create-container/more-options';
import { PrivilegeOptions } from './create-container/privilege-options';
import { t } from '@/lib/i18n';

/** Create Container: image, name, ports, the web page's address, env, volumes, network, restart policy, limits — and, in closed sections, a graphics card, devices, privileges and the smaller settings. */
export function CreateContainerDialog({ image = '', networks, onClose, onCreated }: { image?: string; networks: NetworkItem[]; onClose: () => void; onCreated: (id: string) => void }) {
  const create = useCreateContainer();
  const [f, setF] = useState<ContainerBaseForm>({ name: '', image, ports: '', env: '', volumes: '', restart: 'unless-stopped', command: '', network: '', memoryMb: '', cpus: '', webUi: '' });
  const host = useDockerCreateOptions().data;
  const [x, setAllX] = useState<ContainerExtrasForm>(NO_EXTRAS);
  const setX = (patch: Partial<ContainerExtrasForm>) => setAllX((was) => ({ ...was, ...patch }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const failed = (section: keyof typeof EXTRA_SECTIONS) => EXTRA_SECTIONS[section].some((k) => errors[k]);
  const set = (k: keyof ContainerBaseForm) => (e: { target: { value: string } }) => setF((was) => ({ ...was, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = createContainerSchema.safeParse({ ...f, ...extrasInput(x), ports: lines(f.ports), env: lines(f.env), volumes: lines(f.volumes), command: f.command || undefined, network: f.network || undefined, memoryMb: f.memoryMb.trim() ? Number(f.memoryMb) : undefined, cpus: f.cpus.trim() ? Number(f.cpus) : undefined, webUi: f.webUi.trim() || undefined });
    if (!parsed.success) return setErrors(firstErrors(parsed.error.flatten().fieldErrors));
    try {
      const r = await create.mutateAsync(parsed.data);
      onCreated(r.id);
      onClose();
    } catch (err) {
      if (err instanceof Error && err.message === 'Cancelled') return;
      setErrors(err instanceof ApiError ? { ...firstErrors(err.fieldErrors), _: err.message } : { _: 'Could not create the container' });
    }
  }

  return (
    <Dialog
      title={t('Create Container')}
      subtitle={t("The image is pulled if the server doesn't have it yet.")}
      width="40rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="create-container" variant="solid" disabled={create.isPending} className="h-[2.3rem] px-[1.2rem]">
            {create.isPending ? t('Creating… (pulling image)') : t('Create & Start')}
          </Button>
        </>
      }
    >
      <form id="create-container" onSubmit={onSubmit} className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.85rem] sm:grid-cols-2">
        <Field label={t('Image')} error={errors.image} required hint={t('e.g. nginx:latest, ghcr.io/org/app:1.2')}>
          <TextInput data-autofocus={!image} value={f.image} onChange={set('image')} placeholder={t('nginx:latest')} invalid={!!errors.image} />
        </Field>
        <Field label={t('Name')} error={errors.name} required>
          <TextInput data-autofocus={!!image} value={f.name} onChange={set('name')} placeholder={t('my-app')} invalid={!!errors.name} />
        </Field>
        <BaseOptions f={f} set={set} networks={networks} errors={errors} />
        <OptionsSection title={t('Graphics card and devices')} summary={[x.gpu === 'dri' ? '/dev/dri' : x.gpu ? 'NVIDIA' : '', ...x.devices].filter(Boolean).join(', ') || undefined} error={failed('devices')}>
          <DeviceOptions x={x} set={setX} host={host} errors={errors} />
        </OptionsSection>
        <OptionsSection title={t('Privileges')} summary={x.privileged ? t('Privileged') : x.caps.join(', ') || undefined} error={failed('privileges')}>
          <PrivilegeOptions x={x} set={setX} errors={errors} />
        </OptionsSection>
        <OptionsSection title={t('More settings')} summary={[x.hostname, x.user].filter(Boolean).join(', ') || undefined} error={failed('more')}>
          <MoreOptions x={x} set={setX} errors={errors} />
        </OptionsSection>
        {errors._ && <p className="text-[0.8rem] whitespace-pre-wrap text-red sm:col-span-2">{errors._}</p>}
      </form>
    </Dialog>
  );
}
