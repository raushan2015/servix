// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me, MePreferences } from '@servix/types';
import { Field, SelectInput } from '@/components/form/fields';
import { useUpdatePreferences } from '../../api/actions/use-update-preferences';
import { useUpdateProfile } from '../../api/actions/use-update-profile';
import { formatDate, LANGUAGES, TIMEZONES, timezoneLabel } from '../../profile-format';
import { ChoiceGroup } from '../choice-group';
import { ProfileCard } from '../profile-card';
import { chooseLanguage, t } from '@/lib/i18n';
import { useLanguage } from '@/lib/i18n/context';

type DateFormat = NonNullable<MePreferences['dateFormat']>;
const DATE_FORMATS: DateFormat[] = ['MMM d, yyyy', 'yyyy-MM-dd', 'dd/MM/yyyy'];

/** Appearance + Language & Region; every change saves immediately. */
export function PreferencesTabPanel({ me, now }: { me: Me; now: number }) {
  const prefs = useUpdatePreferences();
  const profile = useUpdateProfile();
  // What the panel shows now: the browser's choice can differ from the profile (picked on the sign-in page).
  const shown = useLanguage();
  const { user } = me;
  const p = user.preferences;
  const sample = new Date(now).toISOString();
  const timezones = user.timezone && !TIMEZONES.includes(user.timezone) ? [user.timezone, ...TIMEZONES] : TIMEZONES;

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,0.957fr)_minmax(0,1fr)] gap-[0.95rem]">
      <ProfileCard title={t('Appearance')}>
        <div className="mt-[1rem] flex flex-col gap-[1.3rem]">
          <ChoiceGroup
            label={t('Date Format')}
            value={p.dateFormat ?? 'MMM d, yyyy'}
            onChange={(dateFormat) => prefs.mutate({ dateFormat })}
            options={DATE_FORMATS.map((f) => ({ value: f, label: formatDate(sample, f, user.timezone), sub: f }))}
          />
          <p className="text-[0.78rem] text-muted">{t('Saved to your account and used on every device you sign in from.')}</p>
        </div>
      </ProfileCard>
      <ProfileCard title={t('Language & Region')}>
        <div className="mt-[1rem] grid grid-cols-2 gap-[1rem]">
          <Field label={t('Language')} hint={t('The panel is shown in it, and agents write their reports and comments to you in it.')}>
            <SelectInput value={shown} onChange={(e) => {
                const language = e.target.value;
                profile.mutate({ language }, { onSuccess: () => chooseLanguage(language) });
              }}>
              {Object.entries(LANGUAGES).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label={t('Timezone')} hint={t('Dates and times are shown in this timezone')}>
            <SelectInput value={user.timezone ?? 'UTC'} onChange={(e) => profile.mutate({ timezone: e.target.value })}>
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {timezoneLabel(tz)}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
        <dl className="mt-[1.4rem] grid grid-cols-[9rem_minmax(0,1fr)] gap-y-[0.6rem] text-[0.86rem]">
          <dt className="text-ink-2">{t('Local time')}</dt>
          <dd className="text-ink">
            {new Intl.DateTimeFormat('en-GB', { timeZone: user.timezone ?? 'UTC', hour: '2-digit', minute: '2-digit', weekday: 'long' }).format(now)}
          </dd>
          <dt className="text-ink-2">{t('Today')}</dt>
          <dd className="text-ink">{formatDate(sample, p.dateFormat, user.timezone)}</dd>
        </dl>
        {(prefs.isError || profile.isError) && <p className="mt-[0.8rem] text-[0.8rem] text-red">{t('Could not save — try again.')}</p>}
      </ProfileCard>
    </div>
  );
}
