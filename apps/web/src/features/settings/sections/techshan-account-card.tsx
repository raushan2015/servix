// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { CheckCircle2, Cloud, ExternalLink, RefreshCw, Unlink } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { SectionCard } from './section-card';
import { useMe, useTechshanAccount } from '@/features/profile/api/queries';
import { useConnectTechshan } from '@/features/profile/api/actions/use-connect-techshan';
import { useSyncTechshan } from '@/features/profile/api/actions/use-sync-techshan';
import { useDisconnectTechshan } from '@/features/profile/api/actions/use-disconnect-techshan';
import { t } from '@/lib/i18n';

function resolveFirstName(remoteName: string | null | undefined, email: string, localUser?: { email: string; name: string }): string | null {
  const emailLower = email.trim().toLowerCase();
  const cleanRemote = remoteName?.trim() ?? '';
  const localMatch = localUser && localUser.email.trim().toLowerCase() === emailLower ? localUser.name.trim() : '';
  const candidate = (cleanRemote && cleanRemote.toLowerCase() !== emailLower ? cleanRemote : '') || localMatch;
  if (!candidate || candidate.toLowerCase() === emailLower) return null;
  return candidate.split(/\s+/)[0] || null;
}

export function TechshanAccountCard() {
  const { data } = useTechshanAccount();
  const { data: me } = useMe();
  const connect = useConnectTechshan();
  const sync = useSyncTechshan();
  const disconnect = useDisconnectTechshan();
  const params = useSearchParams();
  const notice = params.get('techshan');

  const error = connect.error ?? sync.error ?? disconnect.error;
  const website = data?.techshanUrl || 'https://techshan.app';
  const accountLinks = (
    <>
      <a
        href={`${website}/register`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-[2.1rem] items-center gap-[0.4rem] rounded-[0.4rem] border border-line px-[0.8rem] text-[0.78rem] text-ink hover:border-brand"
      >
        {t('Create Account')} <ExternalLink className="h-[0.85rem] w-[0.85rem]" />
      </a>
      <a
        href={`${website}/account/servers`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-[2.1rem] items-center gap-[0.4rem] px-[0.4rem] text-[0.78rem] text-ink-2 hover:text-ink"
      >
        {t('Open techshan.app')} <ExternalLink className="h-[0.85rem] w-[0.85rem]" />
      </a>
    </>
  );

  if (!data?.canManage) {
    return (
      <SectionCard title={t('TECHSHAN Account & Mobile Sync')} action={t('Optional')}>
        <p className="text-[0.8rem] text-ink-2">
          {t('Only server administrators can link this panel. Your local sign-in stays the same.')}
        </p>
        <div className="mt-[1rem] flex flex-wrap items-center gap-[0.55rem]">{accountLinks}</div>
      </SectionCard>
    );
  }

  return (
    <SectionCard title={t('TECHSHAN Account & Mobile Sync')} action={t('Optional')}>
      {notice === 'connected' && (
        <div className="mb-[0.8rem] flex items-center gap-[0.5rem] rounded-[0.4rem] border border-green/35 bg-green/10 px-[0.75rem] py-[0.5rem] text-[0.78rem] text-green">
          <CheckCircle2 className="h-[0.95rem] w-[0.95rem] shrink-0" />
          <span>{t('This panel is now linked to your techshan.app account.')}</span>
        </div>
      )}
      {notice === 'error' && (
        <div className="mb-[0.8rem] rounded-[0.4rem] border border-red/35 bg-red/10 px-[0.75rem] py-[0.5rem] text-[0.78rem] text-red">
          {t('The sign-in on techshan.app did not complete. Try again.')}
        </div>
      )}
      {error && (
        <div className="mb-[0.8rem] rounded-[0.4rem] border border-red/35 bg-red/10 px-[0.75rem] py-[0.5rem] text-[0.78rem] text-red">
          {error instanceof Error ? error.message : t('techshan.app could not be reached. Try again later.')}
        </div>
      )}

      <div className="mb-[0.8rem] flex items-center justify-between gap-[0.6rem]">
        <p className="text-[0.8rem] text-ink-2">
          {t('Sign in on techshan.app so this Servix panel appears automatically when you open the Servix mobile app.')}
        </p>
        <span
          className={
            data?.connected
              ? 'shrink-0 rounded-[0.35rem] bg-green/15 px-[0.5rem] py-[0.15rem] text-[0.68rem] font-semibold text-green'
              : 'shrink-0 rounded-[0.35rem] bg-panel-3 px-[0.5rem] py-[0.15rem] text-[0.68rem] text-muted'
          }
        >
          {data?.connected ? t('Connected') : t('Not connected')}
        </span>
      </div>

      <dl className="space-y-[0.55rem] text-[0.84rem]">
        {data?.connected && (
          <div className="grid grid-cols-[9rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Account')}</dt>
            <dd className="break-words text-ink">
              {(() => {
                const email = data.email ?? '';
                const firstName = email ? resolveFirstName(data.name, email, me?.user) : null;
                return firstName ? `${email} (${firstName})` : email;
              })()}
            </dd>
          </div>
        )}
        <div className="grid grid-cols-[9rem_minmax(0,1fr)]">
          <dt className="text-ink-2">{t('Server ID')}</dt>
          <dd className="break-words font-mono text-[0.78rem] text-ink">{data?.serverId ?? '—'}</dd>
        </div>
        <div className="grid grid-cols-[9rem_minmax(0,1fr)]">
          <dt className="text-ink-2">{t('Panel Address')}</dt>
          <dd className="break-words font-mono text-[0.78rem] text-ink">{data?.panelUrl ?? '—'}</dd>
        </div>
        {data?.connected && data.lastSyncedAt && (
          <div className="grid grid-cols-[9rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Last Synced')}</dt>
            <dd className="text-ink">{new Date(data.lastSyncedAt).toLocaleString()}</dd>
          </div>
        )}
      </dl>

      <p className="mt-[0.8rem] text-[0.75rem] text-muted">
        {t('Only this server ID, name, reachable panel address, and version/machine metadata are stored in your techshan.app account. Your panel login credentials, SSH keys, files, and AI chats stay on your server.')}
      </p>

      <div className="mt-[1rem] flex flex-wrap items-center gap-[0.55rem]">
        {!data.connected && (
          <button
            type="button"
            disabled={connect.isPending}
            onClick={() => connect.mutate(undefined)}
            className="inline-flex h-[2.1rem] items-center gap-[0.45rem] rounded-[0.4rem] bg-brand px-[0.9rem] text-[0.8rem] font-medium text-white hover:bg-brand/90 disabled:opacity-60"
          >
            <Cloud className="h-[0.95rem] w-[0.95rem]" />
            {connect.isPending ? t('Opening techshan.app…') : t('Sign in to techshan.app')}
          </button>
        )}
        {data.connected && (
          <>
            <button
              type="button"
              disabled={sync.isPending}
              onClick={() => sync.mutate()}
              className="inline-flex h-[2.1rem] items-center gap-[0.45rem] rounded-[0.4rem] border border-line-strong px-[0.85rem] text-[0.8rem] text-ink hover:border-brand/60 disabled:opacity-60"
            >
              <RefreshCw className={`h-[0.9rem] w-[0.9rem] ${sync.isPending ? 'animate-spin' : ''}`} />
              {sync.isPending ? t('Syncing…') : t('Sync Now')}
            </button>
            <button
              type="button"
              disabled={disconnect.isPending}
              onClick={() => disconnect.mutate()}
              className="inline-flex h-[2.1rem] items-center gap-[0.45rem] rounded-[0.4rem] border border-red/40 px-[0.85rem] text-[0.8rem] text-red hover:border-red disabled:opacity-60"
            >
              <Unlink className="h-[0.9rem] w-[0.9rem]" />
              {disconnect.isPending ? t('Disconnecting…') : t('Sign out of techshan.app here')}
            </button>
          </>
        )}
        {accountLinks}
      </div>
    </SectionCard>
  );
}
