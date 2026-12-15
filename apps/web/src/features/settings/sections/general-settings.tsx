// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { GeneralSettings } from '@servix/types';
import { generalSettingsSchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Field, firstErrors, SelectInput } from '@/components/form/fields';
import { LANGUAGES, TIMEZONES, formatDate, timezoneLabel } from '@/features/profile/profile-format';
import { ApiError } from '@/lib/api';
import { useUpdateGeneral } from '../api/actions/use-update-general';
import { useGeneralSettings } from '../api/queries';
import { PanelAddressCard } from './panel-address-card';
import { SectionCard } from './section-card';
import { t } from '@/lib/i18n';

const CURRENCIES = ['USD', 'JPY', 'NPR', 'INR', 'EUR', 'GBP'];
const FORMATS: GeneralSettings['dateFormat'][] = ['MMM d, yyyy', 'yyyy-MM-dd', 'dd/MM/yyyy'];

export function GeneralSettingsSection() {
  const { data } = useGeneralSettings();
  return (
    <>
      {data && <GeneralForm key={JSON.stringify(data)} initial={data} />}
      <PanelAddressCard />
    </>
  );
}

function GeneralForm({ initial }: { initial: GeneralSettings }) {
  const update = useUpdateGeneral();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const set = (k: keyof GeneralSettings) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm({ ...form, [k]: e.target.value });
  };
  const timezones = TIMEZONES.includes(form.timezone) ? TIMEZONES : [form.timezone, ...TIMEZONES];
  const sample = new Date().toISOString();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = generalSettingsSchema.safeParse(form);
    if (!parsed.success) return setErrors(firstErrors(parsed.error.flatten().fieldErrors));
    try {
      await update.mutateAsync(parsed.data);
      setErrors({});
      setSaved(true);
    } catch (err) {
      setErrors(err instanceof ApiError ? { ...firstErrors(err.fieldErrors), _: err.message } : { _: 'Could not save' });
    }
  }

  return (
    <SectionCard title={t('Organization Defaults')} className="max-w-[48rem]">
      <form onSubmit={onSubmit} className="grid grid-cols-2 gap-x-[1rem] gap-y-[0.95rem]">
        <Field label={t('Timezone')} error={errors.timezone} hint={t('Reports, “today” and “this month” use this timezone')}>
          <SelectInput value={form.timezone} onChange={set('timezone')}>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {timezoneLabel(tz)} — {tz}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t('Default Language')} error={errors.language} hint={t('For members who have not chosen a language. Your own is in Profile › Preferences.')}>
          <SelectInput value={form.language} onChange={set('language')}>
            {Object.entries(LANGUAGES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t('Date Format')} error={errors.dateFormat}>
          <SelectInput value={form.dateFormat} onChange={set('dateFormat')}>
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {formatDate(sample, f, form.timezone)} ({f})
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t('Week Starts On')} error={errors.weekStartsOn}>
          <SelectInput value={form.weekStartsOn} onChange={set('weekStartsOn')}>
            <option value="monday">{t('Monday')}</option>
            <option value="sunday">{t('Sunday')}</option>
          </SelectInput>
        </Field>
        <Field label={t('Currency')} error={errors.currency}>
          <SelectInput value={form.currency} onChange={set('currency')}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectInput>
        </Field>
        {errors._ && <p className="lg:col-span-2 text-[0.8rem] text-red">{errors._}</p>}
        <div className="lg:col-span-2 flex items-center justify-end gap-[0.8rem]">
          {saved && <span role="status" className="text-[0.8rem] text-green">{t('Saved — every page now uses these defaults.')}</span>}
          <Button type="submit" variant="solid" disabled={update.isPending} className="h-[2.3rem] px-[1.3rem]">
            {update.isPending ? t('Saving…') : t('Save Changes')}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}
