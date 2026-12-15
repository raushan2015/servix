// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ApiKeyItem, MeUser } from '@servix/types';
import { KeyRound, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useRevokeApiKey } from '../api/actions/use-revoke-api-key';
import { useApiKeys } from '../api/queries';
import { formatDate, longAgo } from '../profile-format';
import { ProfileCard } from './profile-card';
import { t } from '@/lib/i18n';

/** Profile › API Access — the caller's keys (prefix only; secrets are never shown again). */
export function ApiKeysCard({ user, now, className }: { user: MeUser; now: number; className?: string }) {
  const keys = useApiKeys();
  const revoke = useRevokeApiKey();
  const [confirming, setConfirming] = useState<ApiKeyItem | null>(null);
  const fmt = (iso: string) => formatDate(iso, user.preferences.dateFormat, user.timezone);
  const expired = (k: ApiKeyItem) => !!k.expiresAt && new Date(k.expiresAt).getTime() < now;

  return (
    <ProfileCard title={t('API Keys')} className={className} action={<span className="text-[0.8rem] text-muted">{keys.data?.length ?? 0} {t('of 20')}</span>}>
      <div className="mt-[0.8rem] grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_2.2rem] max-lg:min-w-[38rem] border-b border-line pb-[0.45rem] text-[0.74rem] text-muted uppercase">
        <span>{t('Name')}</span>
        <span>{t('Key')}</span>
        <span>{t('Created')}</span>
        <span>{t('Last used')}</span>
        <span>{t('Expires')}</span>
        <span />
      </div>
      <ul className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        {keys.data?.map((k) => (
          <li key={k.id} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_2.2rem] max-lg:min-w-[38rem] items-center border-b border-line-soft py-[0.6rem] text-[0.85rem]">
            <span className="flex min-w-0 items-center gap-[0.55rem] text-ink">
              <KeyRound className="h-[0.95rem] w-[0.95rem] shrink-0 text-brand-2" /> <span className="truncate">{k.name}</span>
              <span className={`shrink-0 rounded-[0.25rem] border px-[0.3rem] py-[0.02rem] text-[0.62rem] whitespace-nowrap ${k.scope === 'full' ? 'border-amber/40 bg-amber/10 text-amber' : 'border-line-strong text-ink-2'}`}>{k.scope === 'full' ? t('Full access') : t('Read only')}</span>
            </span>
            <code className="font-mono text-[0.8rem] text-ink-2">{k.prefix}…</code>
            <span className="text-ink-2">{fmt(k.createdAt)}</span>
            <span className="text-ink-2">{k.lastUsedAt ? longAgo(k.lastUsedAt, now) : t('Never')}</span>
            <span className={expired(k) ? 'text-red' : 'text-ink-2'}>{k.expiresAt ? (expired(k) ? t('Expired') : fmt(k.expiresAt)) : t('Never')}</span>
            <button
              type="button"
              aria-label={t('Revoke {name}', { name: k.name })}
              title={t('Revoke')}
              disabled={revoke.isPending}
              onClick={() => setConfirming(k)}
              className="flex h-[1.9rem] w-[1.9rem] items-center justify-center rounded-[0.35rem] text-ink-2 hover:bg-red/10 hover:text-red"
            >
              <Trash2 className="h-[0.95rem] w-[0.95rem]" />
            </button>
          </li>
        ))}
        {keys.data?.length === 0 && (
          <li className="flex h-full flex-col items-center justify-center py-[2rem] text-center text-[0.86rem] text-ink-2">
            <KeyRound className="mb-[0.6rem] h-[1.6rem] w-[1.6rem] text-muted" />
            {t('No API keys yet.')}
            <span className="text-[0.78rem] text-muted">{t('Create one to call the Servix API from scripts and CI.')}</span>
          </li>
        )}
      </ul>
      {confirming && (
        <ConfirmDialog
          title={t('Revoke {name}?', { name: confirming.name })}
          body={t('Revoke "{name}"? Anything using it stops working immediately.', { name: confirming.name })}
          confirm={t('Revoke')}
          onConfirm={() => revoke.mutateAsync(confirming.id)}
          onClose={() => setConfirming(null)}
        />
      )}
    </ProfileCard>
  );
}
