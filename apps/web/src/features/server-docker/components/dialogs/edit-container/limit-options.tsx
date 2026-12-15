// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import type { ContainerBaseForm } from '../create-container/base-options';

/** What a container takes while it runs: restart policy, memory and CPU limits. All that is offered for a container whose other settings are kept elsewhere. */
export function LimitOptions({ f, set, errors }: { f: ContainerBaseForm; set: (k: keyof ContainerBaseForm) => (e: { target: { value: string } }) => void; errors: Record<string, string> }) {
  return (
    <>
      <Field label={t('Restart policy')} error={errors.restart}>
        <SelectInput value={f.restart} onChange={set('restart')}>
          <option value="unless-stopped">{t('Unless stopped')}</option>
          <option value="always">{t('Always')}</option>
          <option value="on-failure">{t('On failure')}</option>
          <option value="no">{t('Never')}</option>
        </SelectInput>
      </Field>
      <Field label={t('Memory limit (MB)')} error={errors.memoryMb} hint={t('Empty = no limit')}>
        <TextInput value={f.memoryMb} onChange={set('memoryMb')} inputMode="numeric" placeholder={t('No limit')} invalid={!!errors.memoryMb} />
      </Field>
      <Field label={t('CPU limit (cores)')} error={errors.cpus} hint={t('e.g. 0.5 or 2 — empty = no limit')}>
        <TextInput value={f.cpus} onChange={set('cpus')} inputMode="decimal" placeholder={t('No limit')} invalid={!!errors.cpus} />
      </Field>
    </>
  );
}
