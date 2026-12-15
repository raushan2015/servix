// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { VM_OS_FAMILIES, type VmOsFamily } from '@servix/types';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import { OS_NAME, OsTile } from '../../os-icon';
import type { MoreOptions } from './more-options';

/** The VM's icon and the address of the web page it serves. */
export function LookOptions({
  m,
  set,
  family,
  errors,
}: {
  m: MoreOptions;
  set: (patch: Partial<MoreOptions>) => void;
  /** The icon the VM gets when none is chosen (the template's). */
  family: VmOsFamily | undefined;
  errors: Record<string, string>;
}) {
  const names = [...VM_OS_FAMILIES].sort((a, b) => OS_NAME[a].localeCompare(OS_NAME[b]));
  return (
    <>
      <Field label={t('Icon')} error={errors.icon}>
        <span className="flex flex-nowrap items-center gap-[0.6rem]">
          <OsTile family={(m.icon as VmOsFamily) || family || 'other'} size="2.35rem" />
          <span className="min-w-0 flex-1">
            <SelectInput value={m.icon} onChange={(e) => set({ icon: e.target.value })}>
              <option value="">{t('Automatic (from the system installed)')}</option>
              {names.map((f) => (
                <option key={f} value={f}>
                  {OS_NAME[f]}
                </option>
              ))}
            </SelectInput>
          </span>
        </span>
      </Field>
      <Field
        label={t('WebUI')}
        error={errors.webUi}
        hint={t('Optional. Opens from the VM’s menu; [IP] stands for the VM’s address, e.g. http://[IP]:8080')}
      >
        <TextInput
          value={m.webUi}
          placeholder="http://[IP]:8080"
          onChange={(e) => set({ webUi: e.target.value })}
          invalid={!!errors.webUi}
        />
      </Field>
    </>
  );
}
