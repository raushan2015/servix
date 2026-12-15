// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MeUser } from '@servix/types';
import { updateProfileSchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, firstErrors, SelectInput, TextArea, TextInput } from '@/components/form/fields';
import { ApiError } from '@/lib/api';
import { useUpdateProfile } from '../api/actions/use-update-profile';
import { LANGUAGES, TIMEZONES, timezoneLabel } from '../profile-format';
import { chooseLanguage, t } from '@/lib/i18n';
import { useLanguage } from '@/lib/i18n/context';

export type EditSection = 'personal' | 'professional';

/** Edit Profile — both information cards in one form; `section` decides which field gets focus. */
export function EditProfileDialog({ user, section, onClose }: { user: MeUser; section: EditSection; onClose: () => void }) {
  const update = useUpdateProfile();
  const shown = useLanguage();
  const [form, setForm] = useState({
    name: user.name,
    phone: user.phone ?? '',
    location: user.location ?? '',
    timezone: user.timezone ?? 'UTC',
    language: shown,
    title: user.title ?? '',
    bio: user.bio ?? '',
    responsibilities: user.responsibilities ?? '',
    skills: user.skills.join(', '),
    website: user.website ?? '',
    linkedin: user.linkedin ?? '',
    github: user.github ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const timezones = TIMEZONES.includes(form.timezone) ? TIMEZONES : [form.timezone, ...TIMEZONES];

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = updateProfileSchema.safeParse({
      ...form,
      skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean),
    });
    if (!parsed.success) return setErrors(firstErrors(parsed.error.flatten().fieldErrors));
    try {
      await update.mutateAsync(parsed.data);
      onClose();
      // The panel follows the language of the profile.
      if (form.language !== shown) chooseLanguage(form.language);
    } catch (err) {
      setErrors(err instanceof ApiError ? { ...firstErrors(err.fieldErrors), _: err.message } : { _: 'Could not save your profile' });
    }
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const input = (k: keyof typeof form, label: string, props: { autoFocus?: boolean; placeholder?: string; type?: string } = {}) => (
    <Field label={label} error={errors[k]}>
      <TextInput value={form[k]} onChange={set(k)} invalid={!!errors[k]} type={props.type} placeholder={props.placeholder} data-autofocus={props.autoFocus || undefined} />
    </Field>
  );
  const heading = 'lg:col-span-2 text-[0.78rem] font-semibold tracking-[0.06em] text-muted uppercase';

  return (
    <Dialog
      title={t('Edit Profile')}
      subtitle={t('Update your personal and professional information.')}
      width="44rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="edit-profile" variant="solid" disabled={update.isPending} className="h-[2.3rem] px-[1.2rem]">
            {update.isPending ? t('Saving…') : t('Save Changes')}
          </Button>
        </>
      }
    >
      <form id="edit-profile" onSubmit={onSubmit} className="grid grid-cols-2 gap-x-[1rem] gap-y-[0.85rem]">
        <p className={heading}>{t('Personal Information')}</p>
        {input('name', 'Full Name', { autoFocus: section === 'personal' })}
        {input('phone', 'Phone Number', { type: 'tel' })}
        {input('location', 'Location', { placeholder: t('City, Region, Country') })}
        {input('title', 'Title')}
        <Field label={t('Timezone')} error={errors.timezone}>
          <SelectInput value={form.timezone} onChange={set('timezone')}>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {timezoneLabel(tz)}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t('Language')} error={errors.language}>
          <SelectInput value={form.language} onChange={set('language')}>
            {Object.entries(LANGUAGES).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className="lg:col-span-2">
          <Field label={t('Bio')} error={errors.bio}>
            <TextArea value={form.bio} onChange={set('bio')} rows={3} maxLength={500} />
          </Field>
        </div>

        <p className={`${heading} mt-[0.4rem]`}>{t('Professional Information')}</p>
        <div className="lg:col-span-2">{input('responsibilities', 'Responsibilities', { autoFocus: section === 'professional' })}</div>
        <div className="lg:col-span-2">
          <Field label={t('Skills & Interests')} error={errors.skills} hint={t('Separate with commas')}>
            <TextInput value={form.skills} onChange={set('skills')} invalid={!!errors.skills} />
          </Field>
        </div>
        {input('website', 'Website', { type: 'url', placeholder: 'https://' })}
        {input('linkedin', 'LinkedIn', { type: 'url', placeholder: 'https://linkedin.com/in/…' })}
        {input('github', 'GitHub', { type: 'url', placeholder: 'https://github.com/…' })}
        {errors._ && <p className="lg:col-span-2 text-[0.78rem] text-red">{errors._}</p>}
      </form>
    </Dialog>
  );
}
