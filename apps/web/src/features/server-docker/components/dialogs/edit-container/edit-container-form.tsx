// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ContainerDetail, ContainerSettings, DockerCreateOptions, NetworkItem } from '@servix/types';
import { recreateContainerSchema, updateContainerSchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, firstErrors, TextInput } from '@/components/form/fields';
import { OptionsSection } from '@/components/form/options-section';
import { ApiError } from '@/lib/api';
import { useRecreateContainer } from '../../../api/actions/use-recreate-container';
import { useUpdateContainer } from '../../../api/actions/use-update-container';
import { BaseOptions, lines, type ContainerBaseForm } from '../create-container/base-options';
import { EXTRA_SECTIONS, extrasForm, extrasInput, type ContainerExtrasForm } from '../create-container/container-extras';
import { DeviceOptions } from '../create-container/device-options';
import { MoreOptions } from '../create-container/more-options';
import { PrivilegeOptions } from '../create-container/privilege-options';
import { LimitOptions } from './limit-options';
import { t } from '@/lib/i18n';

const num = (s: string) => (s.trim() === '' ? 0 : Number(s));

/**
 * The form of Edit Container: everything Create Container sets. Name, restart policy and limits apply at once; a change to
 * anything else makes the container again (`onRemade` gets the new one's id). A container started with --rm
 * cannot be made again, so only the first three are offered for it.
 */
export function EditContainerForm({ c, settings, host, networks, onClose, onRemade }: { c: ContainerDetail; settings: ContainerSettings; host: DockerCreateOptions | undefined; networks: NetworkItem[]; onClose: () => void; onRemade: (id: string) => void }) {
  const update = useUpdateContainer();
  const remake = useRecreateContainer();
  const full = !settings.selfRemoving;
  const [was] = useState<{ f: ContainerBaseForm; x: ContainerExtrasForm }>(() => ({
    f: {
      name: c.name,
      image: settings.image,
      ports: settings.ports.join('\n'),
      env: settings.env.join('\n'),
      volumes: settings.volumes.join('\n'),
      restart: c.restartPolicy,
      command: settings.command,
      network: settings.network,
      memoryMb: c.limits.memory ? String(Math.round(c.limits.memory / 1024 ** 2)) : '',
      cpus: c.limits.cpus ? String(c.limits.cpus) : '',
      webUi: settings.webUi ?? '',
    },
    x: extrasForm(settings, host?.devices.map((d) => d.path)),
  }));
  const [f, setF] = useState(was.f);
  const [x, setAllX] = useState(was.x);
  const setX = (patch: Partial<ContainerExtrasForm>) => setAllX((before) => ({ ...before, ...patch }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const failed = (section: keyof typeof EXTRA_SECTIONS) => EXTRA_SECTIONS[section].some((k) => errors[k]);
  const set = (k: keyof ContainerBaseForm) => (e: { target: { value: string } }) => setF((before) => ({ ...before, [k]: e.target.value }));
  // What cannot be changed on a container that exists: Docker makes it again for these.
  const made = (b: ContainerBaseForm, e: ContainerExtrasForm) => JSON.stringify([b.image.trim(), lines(b.ports), lines(b.volumes), lines(b.env), b.command, b.network, b.webUi.trim(), extrasInput(e)]);
  const again = full && made(f, x) !== made(was.f, was.x);
  const pending = update.isPending || remake.isPending;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const limits = { name: f.name.trim(), restart: f.restart, memoryMb: num(f.memoryMb), cpus: num(f.cpus) };
    const parsed = again
      ? recreateContainerSchema.safeParse({ id: c.id, label: c.name, ...limits, image: f.image.trim(), ports: lines(f.ports), env: lines(f.env), volumes: lines(f.volumes), command: f.command, network: f.network, webUi: f.webUi.trim() || undefined, ...extrasInput(x) })
      : updateContainerSchema.safeParse({ id: c.id, label: c.name, ...limits });
    if (!parsed.success) return setErrors(firstErrors(parsed.error.flatten().fieldErrors));
    try {
      if (again) onRemade((await remake.mutateAsync(parsed.data as Parameters<typeof remake.mutateAsync>[0])).id);
      else await update.mutateAsync(parsed.data);
      onClose();
    } catch (err) {
      if (err instanceof Error && err.message === 'Cancelled') return;
      setErrors(err instanceof ApiError ? { ...firstErrors(err.fieldErrors), _: err.message } : { _: 'Could not save the changes' });
    }
  }

  return (
    <Dialog
      title={t('Edit {name}', { name: c.name })}
      subtitle={
        settings.selfRemoving
          ? t('This container removes itself when it stops, so its image, ports and volumes cannot be changed: create a new one for that. What is here applies at once; the container is not restarted.')
          : settings.stack
            ? t('Name, restart policy and limits apply at once. Any other change makes the container again with the new settings. It stays in the stack {stack}, but the stack’s compose file is not changed: deploying the stack again can bring back what the file says.', { stack: settings.stack })
            : t('Name, restart policy and limits apply at once. Any other change makes the container again with the new settings: it stops for a moment, its volumes stay, and files written inside it outside a volume are lost.')
      }
      width={full ? '40rem' : '34rem'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="edit-container" variant="solid" disabled={pending} className="h-[2.3rem] px-[1.2rem]">
            {remake.isPending ? t('Recreating…') : update.isPending ? t('Saving…') : again ? t('Save & Recreate') : t('Save changes')}
          </Button>
        </>
      }
    >
      <form id="edit-container" onSubmit={onSubmit} className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.85rem] sm:grid-cols-2">
        <Field label={t('Name')} error={errors.name} required>
          <TextInput data-autofocus value={f.name} onChange={set('name')} invalid={!!errors.name} />
        </Field>
        {full ? (
          <>
            <Field label={t('Image')} error={errors.image} required hint={t('Another tag here moves the container to that version of the image.')}>
              <TextInput value={f.image} onChange={set('image')} invalid={!!errors.image} />
            </Field>
            <BaseOptions f={f} set={set} networks={networks} errors={errors} edit />
            <OptionsSection title={t('Graphics card and devices')} summary={[x.gpu === 'dri' ? '/dev/dri' : x.gpu ? 'NVIDIA' : '', ...x.devices, ...lines(x.otherDevices)].filter(Boolean).join(', ') || undefined} error={failed('devices')}>
              <DeviceOptions x={x} set={setX} host={host} errors={errors} />
            </OptionsSection>
            <OptionsSection title={t('Privileges')} summary={x.privileged ? t('Privileged') : [...x.caps, x.otherCaps].filter(Boolean).join(', ') || undefined} error={failed('privileges')}>
              <PrivilegeOptions x={x} set={setX} errors={errors} />
            </OptionsSection>
            <OptionsSection title={t('More settings')} summary={[x.hostname, x.user].filter(Boolean).join(', ') || undefined} error={failed('more')}>
              <MoreOptions x={x} set={setX} errors={errors} />
            </OptionsSection>
          </>
        ) : (
          <LimitOptions f={f} set={set} errors={errors} />
        )}
        {errors._ && <p className="text-[0.8rem] whitespace-pre-wrap text-red sm:col-span-2">{errors._}</p>}
      </form>
    </Dialog>
  );
}
