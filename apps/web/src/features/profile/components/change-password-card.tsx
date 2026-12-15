// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button, CheckBox } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Field, TextInput } from '@/components/form/fields';
import { useChangePassword } from '../api/actions/use-change-password';
import { ProfileCard } from './profile-card';
import { t, tk } from '@/lib/i18n';

const RULES: [string, (p: string) => boolean][] = [
  [tk('At least 8 characters'), (p) => p.length >= 8],
  [tk('An uppercase and a lowercase letter'), (p) => /[a-z]/.test(p) && /[A-Z]/.test(p)],
  [tk('A number'), (p) => /\d/.test(p)],
  [tk('A symbol'), (p) => /[^A-Za-z0-9]/.test(p)],
];

export function ChangePasswordCard({ className }: { className?: string }) {
  const change = useChangePassword();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setDone(false);
    if (!RULES.every(([, ok]) => ok(form.next))) return setError(t('The new password does not meet the rules below'));
    if (form.next !== form.confirm) return setError(t('The passwords do not match'));
    try {
      await change.mutateAsync({ currentPassword: form.current, newPassword: form.next, revokeOtherSessions: revokeOthers });
      setForm({ current: '', next: '', confirm: '' });
      setError(undefined);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not change the password'));
    }
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  return (
    <ProfileCard title={t('Change Password')} className={className}>
      <form onSubmit={onSubmit} className="mt-[0.9rem] flex flex-1 flex-col gap-[0.8rem]">
        <Field label={t('Current Password')}>
          <TextInput type="password" autoComplete="current-password" value={form.current} onChange={set('current')} required />
        </Field>
        <div className="grid grid-cols-2 gap-[0.9rem]">
          <Field label={t('New Password')}>
            <TextInput type="password" autoComplete="new-password" value={form.next} onChange={set('next')} required />
          </Field>
          <Field label={t('Confirm New Password')}>
            <TextInput type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required invalid={!!form.confirm && form.confirm !== form.next} />
          </Field>
        </div>
        <ul className="grid grid-cols-2 gap-y-[0.3rem] text-[0.78rem]">
          {RULES.map(([label, ok]) => (
            <li key={label} className={ok(form.next) ? 'text-green' : 'text-muted'}>
              {ok(form.next) ? '✓' : '•'} {t(label)}
            </li>
          ))}
        </ul>
        <label className="flex cursor-pointer items-center gap-[0.55rem] text-[0.82rem] text-ink-2">
          <input type="checkbox" className="sr-only" checked={revokeOthers} onChange={(e) => setRevokeOthers(e.target.checked)} />
          <CheckBox checked={revokeOthers} /> {t('Sign out of all other devices')}
        </label>
        {error && <p role="alert" className="text-[0.8rem] text-red">{error}</p>}
        {done && <p role="status" className="text-[0.8rem] text-green">{t('Password updated.')}</p>}
        <div className="flex justify-end">
          <Button type="submit" variant="solid" disabled={change.isPending} className="h-[2.3rem] px-[1.2rem]">
            {change.isPending ? t('Updating…') : t('Update Password')}
          </Button>
        </div>
      </form>
    </ProfileCard>
  );
}
