// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { updateCompanySchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Field, firstErrors, SelectInput, TextInput } from '@/components/form/fields';
import { ApiError } from '@/lib/api';
import { useUpdateCompany } from '../api/actions/use-update-company';
import { useCompany } from '../api/queries';
import { SectionCard } from './section-card';
import { t } from '@/lib/i18n';

const SIZES = ['1-10', '11-50', '51-200', '201-1000', '1000+'] as const;

export function CompanyProfileSection() {
  const { data } = useCompany();
  if (!data) return null;
  return <CompanyForm key={data.slug} initial={data} />;
}

function CompanyForm({ initial }: { initial: NonNullable<ReturnType<typeof useCompany>['data']> }) {
  const update = useUpdateCompany();
  const [kind, setKind] = useState(initial.kind);
  const isCompany = kind === 'company';
  const [form, setForm] = useState({
    name: initial.name,
    tagline: initial.tagline ?? '',
    industry: initial.industry ?? '',
    size: initial.size ?? '',
    country: initial.country ?? '',
    website: initial.website ?? '',
    phone: initial.phone ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm({ ...form, [k]: e.target.value });
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    // A personal workspace only has a name; the company details stay stored in case it becomes a company again.
    const parsed = updateCompanySchema.safeParse(isCompany ? { kind, ...form, size: form.size || null, country: form.country || null } : { kind, name: form.name });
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
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-[1rem]">
      <SectionCard title={isCompany ? t('Company Details') : t('Workspace Details')}>
        <form onSubmit={onSubmit} className="grid grid-cols-2 gap-x-[1rem] gap-y-[0.9rem]">
          <fieldset className="col-span-2">
            <legend className="text-[0.8rem] text-ink-2">{t('How do you use this workspace?')}</legend>
            <div role="radiogroup" aria-label={t('Workspace type')} className="mt-[0.4rem] grid grid-cols-2 gap-[0.6rem]">
              {(
                [
                  ['personal', 'On my own', 'Just you and your server. No company details needed.'],
                  ['company', 'As a company', 'Add a company name, industry, size and website.'],
                ] as const
              ).map(([value, title, sub]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={kind === value}
                  onClick={() => {
                    setSaved(false);
                    setKind(value);
                  }}
                  className={`rounded-[0.5rem] border px-[0.8rem] py-[0.6rem] text-left transition-colors ${kind === value ? 'border-brand bg-brand/10' : 'border-line hover:border-line-strong'}`}
                >
                  <span className="block text-[0.86rem] font-medium text-ink">{title}</span>
                  <span className="mt-[0.15rem] block text-[0.74rem] text-ink-2">{sub}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <div className={isCompany ? '' : 'col-span-2'}>
            <Field label={isCompany ? t('Company Name') : t('Workspace Name')} error={errors.name} required>
              <TextInput value={form.name} onChange={set('name')} invalid={!!errors.name} />
            </Field>
          </div>
          {isCompany && (
            <>
              <Field label={t('Tagline')} error={errors.tagline}>
                <TextInput value={form.tagline} onChange={set('tagline')} />
              </Field>
              <Field label={t('Industry')} error={errors.industry}>
                <TextInput value={form.industry} onChange={set('industry')} />
              </Field>
              <Field label={t('Company Size')} error={errors.size}>
                <SelectInput value={form.size} onChange={set('size')}>
                  <option value="">—</option>
                  {SIZES.map((s) => (
                    <option key={s} value={s}>
                      {t('{s} people', { s })}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label={t('Country (ISO code)')} error={errors.country} hint={t('e.g. JP, NP, IN')}>
                <TextInput value={form.country} onChange={set('country')} maxLength={2} invalid={!!errors.country} />
              </Field>
              <Field label={t('Phone')} error={errors.phone}>
                <TextInput value={form.phone} onChange={set('phone')} type="tel" />
              </Field>
              <div className="lg:col-span-2">
                <Field label={t('Website')} error={errors.website}>
                  <TextInput value={form.website} onChange={set('website')} type="url" placeholder={t('https://')} invalid={!!errors.website} />
                </Field>
              </div>
            </>
          )}
          {errors._ && <p className="lg:col-span-2 text-[0.8rem] text-red">{errors._}</p>}
          <div className="lg:col-span-2 flex items-center justify-end gap-[0.8rem]">
            {saved && <span role="status" className="text-[0.8rem] text-green">{t('Saved.')}</span>}
            <Button type="submit" variant="solid" disabled={update.isPending} className="h-[2.3rem] px-[1.3rem]">
              {update.isPending ? t('Saving…') : t('Save Changes')}
            </Button>
          </div>
        </form>
      </SectionCard>
      <SectionCard title={t('Workspace')}>
        <dl className="space-y-[0.6rem] text-[0.84rem]">
          {(
            [
              ['Workspace ID', initial.slug],
              ['Type', initial.kind === 'company' ? 'Company' : 'Personal'],
              ['Timezone', initial.timezone],
              ['Created', new Date(initial.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[8rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{k}</dt>
              <dd className="text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-[1rem] text-[0.76rem] text-muted">{t('The timezone is changed under General Settings.')}</p>
      </SectionCard>
    </div>
  );
}
