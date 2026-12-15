// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CreatedApiKey } from '@servix/types';
import { createApiKeySchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Field, firstErrors, SelectInput, TextInput } from '@/components/form/fields';
import { ApiError } from '@/lib/api';
import { useCreateApiKey } from '../api/actions/use-create-api-key';
import { ProfileCard } from './profile-card';
import { t, tk } from '@/lib/i18n';

const EXPIRY = [
  ['30', '30 days'],
  ['90', '90 days'],
  ['365', '1 year'],
] as const;

/** What a key may do. It only looks unless the person chooses otherwise: a key that does everything is the server, to whoever finds it. */
const SCOPE = [
  ['read', tk('Read only')],
  ['full', tk('Full access')],
] as const;

export function CreateApiKeyCard({ onCreated, className }: { onCreated: (key: CreatedApiKey) => void; className?: string }) {
  const create = useCreateApiKey();
  const [name, setName] = useState('');
  const [expiry, setExpiry] = useState('90');
  const [scope, setScope] = useState<'read' | 'full'>('read');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = createApiKeySchema.safeParse({ name, expiresInDays: Number(expiry), scope });
    if (!parsed.success) return setErrors(firstErrors(parsed.error.flatten().fieldErrors));
    try {
      onCreated(await create.mutateAsync(parsed.data));
      setName('');
      setErrors({});
    } catch (err) {
      setErrors({ _: err instanceof ApiError ? err.message : 'Could not create the key' });
    }
  }

  return (
    <ProfileCard title={t('Create API Key')} className={className}>
      <form onSubmit={onSubmit} className="mt-[0.9rem] grid grid-cols-[minmax(0,1fr)_9rem] items-start gap-[0.8rem]">
        <Field label={t('Name')} error={errors.name}>
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. CI deploy')} invalid={!!errors.name} />
        </Field>
        <Field label={t('Expires')}>
          <SelectInput value={expiry} onChange={(e) => setExpiry(e.target.value)}>
            {EXPIRY.map(([v, l]) => (
              <option key={l} value={v}>
                {t(l)}
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className="lg:col-span-2">
          <Field label={t('May do')} hint={scope === 'full' ? t('Everything you may do, without your password: whoever gets this key controls the server.') : t('Looks only: reads what a viewer sees and changes nothing.')}>
            <SelectInput value={scope} onChange={(e) => setScope(e.target.value === 'full' ? 'full' : 'read')}>
              {SCOPE.map(([v, l]) => (
                <option key={v} value={v}>
                  {t(l)}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
        {errors._ && <p className="lg:col-span-2 text-[0.8rem] text-red">{errors._}</p>}
        <div className="lg:col-span-2 flex justify-end">
          <Button type="submit" variant="solid" disabled={create.isPending} className="h-[2.3rem] px-[1.1rem]">
            <Plus className="h-[1rem] w-[1rem]" /> {create.isPending ? t('Creating…') : t('Create Key')}
          </Button>
        </div>
      </form>
    </ProfileCard>
  );
}
