// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Field, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { t } from '@/lib/i18n';
import { COMMON_CAPS, type ContainerExtrasForm } from './container-extras';

/** What the container may do to the server beyond Docker's own limits. */
export function PrivilegeOptions({ x, set, errors }: { x: ContainerExtrasForm; set: (patch: Partial<ContainerExtrasForm>) => void; errors: Record<string, string> }) {
  const pick = (cap: string, on: boolean) => set({ caps: on ? [...x.caps, cap] : x.caps.filter((c) => c !== cap) });
  return (
    <>
      <div className="flex flex-nowrap items-start gap-[0.6rem] text-[0.82rem] text-ink sm:col-span-2">
        <Toggle label={t('Privileged')} checked={x.privileged} onChange={(v) => set({ privileged: v })} />
        <span>
          {t('Privileged')}
          <span className={`block text-[0.72rem] ${x.privileged ? 'text-amber' : 'text-ink-2'}`}>
            {t('The container reaches every device of the server and can change the server itself. Give it only to an image you trust; a capability or a device below is usually enough.')}
          </span>
        </span>
      </div>
      <div className="sm:col-span-2">
        <p className="mb-[0.3rem] text-[0.8rem] text-ink">{t('Added capabilities')}</p>
        <ul className="grid grid-cols-2 gap-x-[1rem] gap-y-[0.15rem] sm:grid-cols-4">
          {COMMON_CAPS.map((c) => (
            <li key={c}>
              <label className="flex min-h-[1.75rem] cursor-pointer items-center gap-[0.5rem] font-mono text-[0.76rem] text-white">
                <input type="checkbox" checked={x.caps.includes(c)} disabled={x.privileged} onChange={(e) => pick(c, e.target.checked)} /> {c}
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div className="sm:col-span-2">
        <Field label={t('Other capabilities')} error={errors.capAdd} hint={t('Separated by spaces, e.g. SYS_RESOURCE PERFMON. NET_ADMIN is what VPN and network programs ask for.')}>
          <TextInput value={x.otherCaps} disabled={x.privileged} onChange={(e) => set({ otherCaps: e.target.value })} className="font-mono" invalid={!!errors.capAdd} />
        </Field>
      </div>
    </>
  );
}
