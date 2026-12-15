// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetworkItem } from '@servix/types';
import { Field, SelectInput, TextArea, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';

/** The settings of Create / Edit Container that are always in view, as the form holds them (text as typed). */
export interface ContainerBaseForm {
  name: string;
  image: string;
  ports: string;
  env: string;
  volumes: string;
  restart: string;
  command: string;
  network: string;
  memoryMb: string;
  cpus: string;
  webUi: string;
}

export const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);

/** Ports, the web page, volumes, environment, restart policy, command, network and limits. `edit`: the container exists, and its environment shows names only. */
export function BaseOptions({ f, set, networks, errors, edit = false }: { f: ContainerBaseForm; set: (k: keyof ContainerBaseForm) => (e: { target: { value: string } }) => void; networks: NetworkItem[]; errors: Record<string, string>; edit?: boolean }) {
  const offered = networks.filter((n) => n.name !== 'bridge' && n.name !== 'none' && n.name !== 'host');
  return (
    <>
      <Field label={t('Ports (one per line)')} error={errors.ports} hint={t('host:container, e.g. 8080:80 — or 127.0.0.1:8080:80 to keep it off the network')}>
        <TextArea rows={3} value={f.ports} onChange={set('ports')} placeholder="8080:80" className="min-h-[4.5rem] font-mono" />
      </Field>
      <Field label={t('Volumes (one per line)')} error={errors.volumes} hint={t('volume:/path or /host/path:/path')}>
        <TextArea rows={3} wrap="off" value={f.volumes} onChange={set('volumes')} placeholder={t('app_data:/data')} className="min-h-[4.5rem] font-mono" />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t('WebUI')} error={errors.webUi} hint={t('Optional. Opens from the container’s menu; [IP] stands for the server’s address and [PORT:80] for the server port mapped to the container’s port 80. Empty = the first port mapped.')}>
          <TextInput value={f.webUi} onChange={set('webUi')} placeholder="http://[IP]:[PORT:8080]" invalid={!!errors.webUi} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label={t('Environment (one per line)')} error={errors.env} hint={edit ? t('KEY=value. •••••• stands for the value a variable has now: leave it to keep the value, type over it to change it.') : t('KEY=value')}>
          <TextArea rows={3} value={f.env} onChange={set('env')} placeholder={t('TZ=Asia/Tokyo')} className="min-h-[4.5rem] font-mono" />
        </Field>
      </div>
      <Field label={t('Restart policy')} error={errors.restart}>
        <SelectInput value={f.restart} onChange={set('restart')}>
          <option value="unless-stopped">{t('Unless stopped')}</option>
          <option value="always">{t('Always')}</option>
          <option value="on-failure">{t('On failure')}</option>
          <option value="no">{t('Never')}</option>
        </SelectInput>
      </Field>
      <Field label={t('Command (optional)')} error={errors.command}>
        <TextInput value={f.command} onChange={set('command')} placeholder={t('Overrides the image command')} />
      </Field>
      <Field label={t('Network')} error={errors.network} hint={t('Containers on the same network reach each other by name')}>
        <SelectInput value={f.network} onChange={set('network')}>
          <option value="">{t('Default (bridge)')}</option>
          <option value="host">{t('Host — the server’s own network (ports are not mapped)')}</option>
          {offered.map((n) => (
            <option key={n.id} value={n.name}>
              {n.name}
            </option>
          ))}
          {/* A network the container is on stays chosen when the list does not offer it (none, another container's). */}
          {f.network && f.network !== 'host' && !offered.some((n) => n.name === f.network) && <option value={f.network}>{f.network}</option>}
        </SelectInput>
      </Field>
      <div className="grid grid-cols-2 gap-x-[0.7rem]">
        <Field label={t('Memory (MB)')} error={errors.memoryMb} hint={t('Empty = no limit')}>
          <TextInput value={f.memoryMb} onChange={set('memoryMb')} inputMode="numeric" placeholder={t('No limit')} invalid={!!errors.memoryMb} />
        </Field>
        <Field label={t('CPUs')} error={errors.cpus} hint="e.g. 0.5">
          <TextInput value={f.cpus} onChange={set('cpus')} inputMode="decimal" placeholder={t('No limit')} invalid={!!errors.cpus} />
        </Field>
      </div>
    </>
  );
}
