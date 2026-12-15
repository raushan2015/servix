// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ServerEmailSettings } from '@servix/types';
import { serverEmailSchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Field, firstErrors, SelectInput, TextInput } from '@/components/form/fields';
import { ApiError } from '@/lib/api';
import { useSendTestEmail } from '../api/actions/use-send-test-email';
import { useUpdateServerEmail } from '../api/actions/use-update-server-email';
import { useServerEmail } from '../api/queries';
import { SectionCard } from './section-card';
import { ServerOwnerNote } from './server-owner-note';
import { t } from '@/lib/i18n';

const TITLE = 'Mail server (SMTP)';
/** The port each kind of connection usually uses; filled in when the kind is changed. */
const USUAL_PORT = { starttls: 587, tls: 465, none: 25 } as const;

/** Email & Notifications › the server every email of this install is sent through. */
export function MailServerCard() {
  const { data, error } = useServerEmail();
  const [saved, setSaved] = useState(false);
  if (error) return <ServerOwnerNote title={TITLE} error={error} />;
  // Kept here: a save brings new data, and the form below starts again from it.
  return data ? <MailServerForm key={JSON.stringify(data)} initial={data} saved={saved} setSaved={setSaved} /> : null;
}

function MailServerForm({ initial, saved, setSaved }: { initial: ServerEmailSettings; saved: boolean; setSaved: (v: boolean) => void }) {
  const update = useUpdateServerEmail();
  const test = useSendTestEmail();
  const [form, setForm] = useState({ host: initial.host, port: String(initial.port), security: initial.security, username: initial.username, fromName: initial.fromName, fromAddress: initial.fromAddress });
  // Empty: the stored password stays as it is.
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setSaved(false);
    test.reset();
    setForm({ ...form, [k]: e.target.value });
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = serverEmailSchema.safeParse({ ...form, port: Number(form.port), ...(password && { password }) });
    if (!parsed.success) return setErrors(firstErrors(parsed.error.flatten().fieldErrors));
    try {
      await update.mutateAsync(parsed.data);
      setErrors({});
      setPassword('');
      setSaved(true);
    } catch (err) {
      setErrors(err instanceof ApiError ? { ...firstErrors(err.fieldErrors), _: err.message } : { _: 'Could not save' });
    }
  }

  const status =
    initial.source === 'panel'
      ? t('Emails are sent through {host}.', { host: initial.host })
      : t('No mail server yet: emails (notifications, the weekly digest) are only written to the log.');

  return (
    <SectionCard title={TITLE} className="max-w-[48rem]">
      <p className="mb-[0.9rem] text-[0.84rem] text-ink-2">{status}</p>
      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.95rem] sm:grid-cols-2">
        <Field label={t('Server')} error={errors.host} hint={t('Leave empty to stop sending emails')}>
          <TextInput value={form.host} onChange={set('host')} placeholder={t('smtp.example.com')} autoComplete="off" spellCheck={false} invalid={!!errors.host} />
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-[0.7rem]">
          <Field label={t('Connection')} error={errors.security}>
            <SelectInput
              value={form.security}
              onChange={(e) => {
                const security = e.target.value as ServerEmailSettings['security'];
                setSaved(false);
                // The port follows the kind of connection unless someone typed their own.
                setForm({ ...form, security, port: Number(form.port) === USUAL_PORT[form.security] ? String(USUAL_PORT[security]) : form.port });
              }}
            >
              <option value="starttls">{t('STARTTLS (usual)')}</option>
              <option value="tls">{t('TLS / SSL')}</option>
              <option value="none">{t('No encryption')}</option>
            </SelectInput>
          </Field>
          <Field label={t('Port')} error={errors.port}>
            <TextInput type="number" inputMode="numeric" min="1" max="65535" value={form.port} onChange={set('port')} invalid={!!errors.port} />
          </Field>
        </div>
        <Field label={t('Username')} error={errors.username} hint={t('Often the full email address')}>
          <TextInput value={form.username} onChange={set('username')} autoComplete="off" spellCheck={false} />
        </Field>
        <Field label={t('Password')} error={errors.password} hint={initial.passwordHint ? t('Leave empty to keep the saved password') : t('Many providers want an app password here')}>
          <TextInput type="password" value={password} onChange={(e) => (setSaved(false), setPassword(e.target.value))} placeholder={initial.passwordHint ?? ''} autoComplete="new-password" />
        </Field>
        <Field label={t('Sender name')} error={errors.fromName}>
          <TextInput value={form.fromName} onChange={set('fromName')} placeholder={t('Servix')} />
        </Field>
        <Field label={t('Sender address')} error={errors.fromAddress} hint={t('Empty: the username, when it is an address')}>
          <TextInput type="email" value={form.fromAddress} onChange={set('fromAddress')} placeholder={t('no-reply@example.com')} autoComplete="off" invalid={!!errors.fromAddress} />
        </Field>
        {errors._ && <p className="text-[0.8rem] text-red sm:col-span-2">{errors._}</p>}
        <div className="flex flex-wrap items-center justify-end gap-[0.8rem] sm:col-span-2">
          {saved && <span role="status" className="mr-auto text-[0.8rem] text-green">{t('Saved — the next email uses it.')}</span>}
          {test.isSuccess && <span role="status" className="mr-auto text-[0.8rem] text-green">{t('Sent to {sentTo}. Check that inbox (and its spam folder).', { sentTo: test.data.sentTo })}</span>}
          {test.isError && <span role="alert" className="mr-auto text-[0.8rem] text-red">{test.error.message}</span>}
          <Button type="button" disabled={test.isPending || initial.source === 'none'} onClick={() => test.mutate()} className="h-[2.3rem] px-[1.1rem]" title={initial.source === 'none' ? t('Save a mail server first') : t('Uses what is saved, not what is typed')}>
            {test.isPending ? t('Sending…') : t('Send test email')}
          </Button>
          <Button type="submit" variant="solid" disabled={update.isPending} className="h-[2.3rem] px-[1.3rem]">
            {update.isPending ? t('Saving…') : t('Save')}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}
