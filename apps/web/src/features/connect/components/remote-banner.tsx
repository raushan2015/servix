// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectRoleLabel } from '@servix/types';
import { AlertTriangle, ArrowLeft, Eye, RefreshCw, Server, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { timeAgo } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useActiveServer } from '../active-server-context';

export function roleLabelText(roleLabel: ConnectRoleLabel | null, customRoleLabel: string | null): string | null {
  if (!roleLabel) return null;
  if (roleLabel === 'custom') return customRoleLabel?.trim() || t('Custom');
  const map: Record<Exclude<ConnectRoleLabel, 'custom'>, string> = {
    production: t('Production'),
    development: t('Development'),
    staging: t('Staging'),
    backup: t('Backup'),
    dedicated_compute: t('Dedicated Compute'),
  };
  return map[roleLabel];
}

export function ServerRoleBadge({
  roleLabel,
  customRoleLabel,
  compact = false,
}: {
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  compact?: boolean;
}) {
  const label = roleLabelText(roleLabel, customRoleLabel);
  if (!label) return null;
  const tone =
    roleLabel === 'production'
      ? 'border-amber/40 bg-amber/15 text-amber'
      : roleLabel === 'staging'
        ? 'border-purple/40 bg-purple/15 text-purple'
        : roleLabel === 'backup'
          ? 'border-cyan/40 bg-cyan/15 text-cyan'
          : 'border-brand/35 bg-brand/15 text-brand-2';
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-[0.3rem] border font-semibold uppercase tracking-[0.04em] ${tone} ${
        compact ? 'px-[0.35rem] py-[0.05rem] text-[0.6rem]' : 'px-[0.45rem] py-[0.1rem] text-[0.66rem]'
      }`}
    >
      {roleLabel === 'production' && <ShieldAlert className="mr-[0.2rem] h-[0.68rem] w-[0.68rem]" />}
      {label}
    </span>
  );
}

/** Persistent status bar shown on supported pages when monitoring a remote connected server. */
export function RemoteReadOnlyBanner() {
  const { isRemote, activeServer, selectServer } = useActiveServer();
  if (!isRemote) return null;

  const isOffline = !activeServer.online;
  const lastSeen = activeServer.lastSeenAt ? timeAgo(activeServer.lastSeenAt) : null;

  return (
    <div
      className={`mb-[0.65rem] flex flex-wrap items-center justify-between gap-[0.6rem] rounded-[0.5rem] border px-[0.85rem] py-[0.55rem] text-[0.78rem] ${
        isOffline ? 'border-red/35 bg-red/10 text-ink' : 'border-brand/35 bg-brand/10 text-ink'
      }`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-[0.55rem]">
        {isOffline ? (
          <AlertTriangle className="h-[0.95rem] w-[0.95rem] shrink-0 text-red" />
        ) : (
          <Eye className="h-[0.95rem] w-[0.95rem] shrink-0 text-brand-2" />
        )}
        <span className="font-semibold text-white">{activeServer.name}</span>
        <ServerRoleBadge roleLabel={activeServer.roleLabel} customRoleLabel={activeServer.customRoleLabel} />
        <span className="text-ink-2">
          {isOffline
            ? lastSeen
              ? t('Remote server is {status}. Any previously displayed metrics may be stale (last updated {when}).', {
                  status: activeServer.status,
                  when: lastSeen,
                })
              : t('Remote server is {status}. Live metrics are unavailable.', { status: activeServer.status })
            : activeServer.accessLevel === 'full_admin' && activeServer.supportsRemoteAdmin
              ? t('Full remote administration active via Servix Connect.')
              : activeServer.accessLevel === 'custom' && activeServer.supportsRemoteAdmin
                ? t('Custom remote access ({count} permissions) via Servix Connect.', {
                    count: activeServer.permissions.length,
                  })
                : t('Read-only remote monitoring via Servix Connect. Control actions are disabled.')}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-[0.45rem]">
        <Link
          href="/settings/servix-connect"
          className="rounded-[0.35rem] border border-line-strong bg-panel px-[0.65rem] py-[0.25rem] text-[0.74rem] text-ink-2 hover:border-brand/60 hover:text-white"
        >
          {t('Manage Connections')}
        </Link>
        <button
          type="button"
          onClick={() => selectServer('local')}
          className="inline-flex items-center gap-[0.35rem] rounded-[0.35rem] border border-brand/40 bg-brand/20 px-[0.65rem] py-[0.25rem] text-[0.74rem] font-medium text-white hover:bg-brand/30"
        >
          <ArrowLeft className="h-[0.8rem] w-[0.8rem]" />
          {t('Switch to Local Server')}
        </button>
      </div>
    </div>
  );
}

/** Explicit unavailable state for pages that do not support remote server operations yet. */
export function RemoteUnsupportedState({ featureName, reason }: { featureName: string; reason?: string }) {
  const { activeServer, selectServer } = useActiveServer();
  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col items-center justify-center px-[1rem] py-[3rem] text-center">
      <div className="max-w-[34rem] rounded-card border border-line-strong bg-panel p-[2rem] shadow-xl">
        <div className="mx-auto flex h-[3.2rem] w-[3.2rem] items-center justify-center rounded-full border border-brand/30 bg-brand/15 text-brand-2">
          <Server className="h-[1.5rem] w-[1.5rem]" />
        </div>
        <div className="mt-[0.9rem] flex items-center justify-center gap-[0.5rem]">
          <h1 className="text-[1.25rem] font-bold text-white">{featureName}</h1>
          <ServerRoleBadge roleLabel={activeServer.roleLabel} customRoleLabel={activeServer.customRoleLabel} />
        </div>
        <p className="mt-[0.55rem] text-[0.86rem] leading-[1.35rem] text-ink-2">
          {reason ??
            t('{feature} is not enabled for remote server {server}. Adjust permissions in Servix Connect to enable it.', {
              feature: featureName,
              server: activeServer.name,
            })}
        </p>
        <p className="mt-[0.4rem] text-[0.76rem] text-muted">
          {t('To protect target servers, actions never fall back to your local machine.')}
        </p>
        <div className="mt-[1.25rem] flex flex-wrap items-center justify-center gap-[0.6rem]">
          <Link
            href="/server"
            className="inline-flex h-[2.2rem] items-center gap-[0.4rem] rounded-[0.4rem] border border-line-strong bg-panel-2 px-[0.95rem] text-[0.82rem] text-ink hover:border-brand/60 hover:text-white"
          >
            <RefreshCw className="h-[0.88rem] w-[0.88rem]" />
            {t('Open Remote Dashboard')}
          </Link>
          <button
            type="button"
            onClick={() => selectServer('local')}
            className="inline-flex h-[2.2rem] items-center gap-[0.4rem] rounded-[0.4rem] bg-brand px-[0.95rem] text-[0.82rem] font-medium text-white hover:bg-brand/90"
          >
            <ArrowLeft className="h-[0.88rem] w-[0.88rem]" />
            {t('Switch to Local Server')}
          </button>
        </div>
      </div>
    </section>
  );
}
