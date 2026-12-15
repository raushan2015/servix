// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { registryLoginSchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, firstErrors, TextInput } from '@/components/form/fields';
import { ApiError } from '@/lib/api';
import { useRegistryLogin } from '../../api/actions/use-registry-login';
import { t } from '@/lib/i18n';

/** Sign the server in to an image registry (Docker Hub, GHCR, a private one) so it can pull private images. */
export function RegistryLoginDialog({ host, onClose }: { host?: string; onClose: () => void }) {
  const login = useRegistryLogin();
  const [f, setF] = useState({ host: host ?? '', username: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((was) => ({ ...was, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = registryLoginSchema.safeParse(f);
    if (!parsed.success) return setErrors(firstErrors(parsed.error.flatten().fieldErrors));
    try {
      await login.mutateAsync(parsed.data);
      onClose();
    } catch (err) {
      if (err instanceof Error && err.message === 'Cancelled') return;
      setErrors(err instanceof ApiError ? { ...firstErrors(err.fieldErrors), _: err.message } : { _: 'Could not sign in' });
    }
  }

  return (
    <Dialog
      title={t('Sign In to a Registry')}
      subtitle={t('The registry checks the sign-in, then the server keeps it in its Docker login file. It is never shown again.')}
      width="30rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="registry-login" variant="solid" disabled={login.isPending} className="h-[2.3rem] px-[1.2rem]">
            {login.isPending ? t('Signing in…') : t('Sign in')}
          </Button>
        </>
      }
    >
      <form id="registry-login" onSubmit={onSubmit} className="space-y-[0.85rem]">
        <Field label={t('Registry')} error={errors.host} required hint={t('docker.io for Docker Hub, ghcr.io for GitHub, or your own host:port')}>
          <TextInput data-autofocus={!host} value={f.host} onChange={set('host')} placeholder={t('ghcr.io')} autoCapitalize="none" autoCorrect="off" spellCheck={false} invalid={!!errors.host} />
        </Field>
        <Field label={t('User name')} error={errors.username} required>
          <TextInput data-autofocus={!!host} value={f.username} onChange={set('username')} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} invalid={!!errors.username} />
        </Field>
        <Field label={t('Password or access token')} error={errors.password} required hint={t('Prefer an access token with read-only rights')}>
          <TextInput type="password" value={f.password} onChange={set('password')} autoComplete="new-password" invalid={!!errors.password} />
        </Field>
        {errors._ && <p className="text-[0.8rem] whitespace-pre-wrap text-red">{errors._}</p>}
      </form>
    </Dialog>
  );
}
