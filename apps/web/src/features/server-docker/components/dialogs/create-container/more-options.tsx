// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Field, TextArea, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import type { ContainerExtrasForm } from './container-extras';

/** The smaller settings of `docker run`: who the container is and what it knows of other hosts. */
export function MoreOptions({ x, set, errors }: { x: ContainerExtrasForm; set: (patch: Partial<ContainerExtrasForm>) => void; errors: Record<string, string> }) {
  const text = (k: 'hostname' | 'user' | 'workdir' | 'shmMb' | 'extraHosts' | 'labels') => (e: { target: { value: string } }) => set({ [k]: e.target.value });
  return (
    <>
      <Field label={t('Host name')} error={errors.hostname} hint={t('The name the container has for itself. Empty = Docker picks one.')}>
        <TextInput value={x.hostname} onChange={text('hostname')} invalid={!!errors.hostname} />
      </Field>
      <Field label={t('User')} error={errors.user} hint={t('Who the program runs as: a number or name, optionally with a group — 1000:1000. Empty = as the image says.')}>
        <TextInput value={x.user} onChange={text('user')} placeholder="1000:1000" invalid={!!errors.user} />
      </Field>
      <Field label={t('Working folder')} error={errors.workdir} hint={t('A path inside the container. Empty = as the image says.')}>
        <TextInput value={x.workdir} onChange={text('workdir')} placeholder="/app" invalid={!!errors.workdir} />
      </Field>
      <Field label={t('Shared memory (MB)')} error={errors.shmMb} hint={t('Size of /dev/shm. Docker gives 64; browsers and databases often want more.')}>
        <TextInput value={x.shmMb} onChange={text('shmMb')} inputMode="numeric" placeholder="64" invalid={!!errors.shmMb} />
      </Field>
      <Field label={t('Extra hosts (one per line)')} error={errors.extraHosts} hint={t('name:address — names the container can reach that DNS does not know')}>
        <TextArea rows={2} value={x.extraHosts} onChange={text('extraHosts')} placeholder="db:192.168.1.10" className="min-h-[3.2rem] font-mono" />
      </Field>
      <Field label={t('Labels (one per line)')} error={errors.labels} hint={t('key=value — read by reverse proxies and update tools')}>
        <TextArea rows={2} value={x.labels} onChange={text('labels')} placeholder="traefik.enable=true" className="min-h-[3.2rem] font-mono" />
      </Field>
    </>
  );
}
