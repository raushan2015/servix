// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectRoleLabel } from '@servix/types';
import { Button } from '@servix/ui';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { t } from '@/lib/i18n';
import { onRemoteConfirmRequest } from '@/lib/remote-confirm';

type Pending = Parameters<Parameters<typeof onRemoteConfirmRequest>[0]>[0];

function formatRoleBadge(role: ConnectRoleLabel | null, custom?: string | null): string | null {
  if (!role) return null;
  if (role === 'custom') return (custom?.trim() || t('Custom')).toUpperCase();
  const map: Record<Exclude<ConnectRoleLabel, 'custom'>, string> = {
    production: t('PRODUCTION'),
    development: t('DEVELOPMENT'),
    staging: t('STAGING'),
    backup: t('BACKUP'),
    dedicated_compute: t('DEDICATED COMPUTE'),
  };
  return map[role];
}

/**
 * Target-bound confirmation dialog shown before destructive remote operations.
 * Identifies exact server name, non-color environment label, installation ID, and resource.
 */
export function RemoteConfirmPrompt() {
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => onRemoteConfirmRequest(setPending), []);
  if (!pending) return null;

  const { request } = pending;
  const roleBadge = formatRoleBadge(request.roleLabel, request.customRoleLabel);
  const isProd = request.roleLabel === 'production';

  const close = (confirmed: boolean) => {
    const current = pending;
    setPending(null);
    if (confirmed) current.resolve();
    else current.reject(new Error(t('Remote operation cancelled')));
  };

  return (
    <Dialog
      title={t('Confirm remote server action')}
      subtitle={t('Verify the target server identity before running this operation.')}
      width="32rem"
      onClose={() => close(false)}
      footer={
        <>
          <Button onClick={() => close(false)} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button
            onClick={() => close(true)}
            variant="solid"
            className="h-[2.3rem] bg-red px-[1.2rem] text-white hover:bg-red/90"
          >
            <AlertTriangle className="h-[1rem] w-[1rem]" />
            {t('Run on {server}', { server: request.serverName })}
          </Button>
        </>
      }
    >
      <div className="space-y-[0.75rem] text-[0.82rem]">
        <div
          className={
            'rounded-[var(--radius-sm)] border p-[0.75rem] ' +
            (isProd ? 'border-amber/50 bg-amber/10' : 'border-line bg-surface-1')
          }
        >
          <div className="flex flex-wrap items-center gap-[0.5rem]">
            <ShieldAlert className={isProd ? 'h-[1.05rem] w-[1.05rem] text-amber' : 'h-[1.05rem] w-[1.05rem] text-brand-2'} />
            <span className="font-semibold text-ink">{request.serverName}</span>
            <span className="rounded bg-surface-2 px-[0.4rem] py-[0.1rem] text-[0.7rem] font-semibold uppercase tracking-wide text-ink-2">
              {t('REMOTE SERVER')}
            </span>
            {roleBadge && (
              <span
                className={
                  'rounded px-[0.45rem] py-[0.1rem] text-[0.7rem] font-bold uppercase tracking-wide ' +
                  (isProd ? 'border border-amber/60 bg-amber/20 text-amber' : 'bg-brand-2/15 text-brand-2')
                }
              >
                {roleBadge}
              </span>
            )}
          </div>
          <div className="mt-[0.45rem] grid gap-[0.2rem] font-mono text-[0.73rem] text-ink-3">
            <div>{t('Installation ID')}: {request.installationId}</div>
            {request.fingerprint && <div>{t('Fingerprint')}: {request.fingerprint}</div>}
          </div>
        </div>

        <div className="rounded-[var(--radius-sm)] border border-line bg-surface-1 p-[0.75rem]">
          <div className="text-[0.75rem] font-medium text-ink-3">{t('Requested operation')}</div>
          <div className="mt-[0.2rem] font-medium text-ink">{request.title}</div>
          <div className="mt-[0.15rem] font-mono text-[0.74rem] text-ink-2">
            {request.targetResource || request.operationId}
          </div>
        </div>

        {request.expectedDisconnect && (
          <div className="rounded-[var(--radius-sm)] border border-amber/40 bg-amber/10 p-[0.7rem] text-[0.78rem] text-ink">
            {t(
              'This action may temporarily interrupt network connectivity or restart the target server. Do not repeat it if the response drops.',
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
