// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { CONNECT_PHASE1_SCOPES, type ConnectRequestView, type ConnectScope } from '@servix/types';
import { Check, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { t, tk } from '@/lib/i18n';
import { useAcceptConnectionRequest } from '../api/actions/use-accept-request';
import { useRejectConnectionRequest } from '../api/actions/use-reject-request';

const SCOPE_LABELS: Partial<Record<ConnectScope, string>> = {
  'monitoring:read': tk('System, CPU, memory, storage & network metrics'),
  'systems:read': tk('Servix platform services & alerts'),
  'docker:summary': tk('Docker engine & container summaries'),
  'vms:summary': tk('Virtual machine summaries'),
  'services:read': tk('Operating system service health'),
};

export function IncomingRequestDialog({
  request,
  onClose,
}: {
  request: ConnectRequestView;
  onClose: () => void;
}) {
  const initialScopes = request.requestedScopes.filter((s): s is ConnectScope =>
    (CONNECT_PHASE1_SCOPES as readonly string[]).includes(s),
  );
  const [grantedScopes, setGrantedScopes] = useState<ConnectScope[]>(
    initialScopes.length ? initialScopes : ['monitoring:read'],
  );

  const acceptMut = useAcceptConnectionRequest();
  const rejectMut = useRejectConnectionRequest();

  const toggleScope = (scope: ConnectScope) => {
    setGrantedScopes((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  };

  const busy = acceptMut.isPending || rejectMut.isPending;
  const errMsg =
    (acceptMut.error instanceof Error ? acceptMut.error.message : null) ??
    (rejectMut.error instanceof Error ? rejectMut.error.message : null);

  return (
    <Dialog
      title={t('Incoming Connection Request')}
      subtitle={t('Review the requesting server’s verified identity before granting access.')}
      width="40rem"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => void rejectMut.mutateAsync(request.id).then(onClose)}
            className="inline-flex h-[2.2rem] items-center gap-[0.35rem] rounded-[0.4rem] border border-red/40 px-[0.9rem] text-[0.82rem] text-red hover:bg-red/10 disabled:opacity-50"
          >
            <X className="h-[0.9rem] w-[0.9rem]" />
            {rejectMut.isPending ? t('Rejecting…') : t('Reject Connection')}
          </button>
          <button
            type="button"
            disabled={busy || grantedScopes.length === 0}
            onClick={() =>
              void acceptMut.mutateAsync({ id: request.id, grantedScopes }).then(onClose)
            }
            className="inline-flex h-[2.2rem] items-center gap-[0.35rem] rounded-[0.4rem] bg-brand px-[1rem] text-[0.82rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
          >
            <Check className="h-[0.9rem] w-[0.9rem]" />
            {acceptMut.isPending ? t('Accepting…') : t('Accept Connection')}
          </button>
        </>
      }
    >
      <div className="space-y-[0.95rem]">
        {errMsg && (
          <div className="rounded-[0.45rem] border border-red/40 bg-red/10 px-[0.8rem] py-[0.55rem] text-[0.8rem] text-red">
            {errMsg}
          </div>
        )}

        <dl className="divide-y divide-line-soft rounded-[0.5rem] border border-line bg-panel-2/50 px-[0.85rem] text-[0.82rem]">
          <div className="grid grid-cols-1 gap-[0.2rem] py-[0.55rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Requesting Server')}</dt>
            <dd className="font-semibold text-white">{request.peerDisplayName}</dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.2rem] py-[0.55rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Server Address')}</dt>
            <dd className="break-all font-mono text-[0.78rem] text-ink">{request.peerAddress}</dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.2rem] py-[0.55rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Identity Fingerprint')}</dt>
            <dd className="break-all font-mono text-[0.75rem] text-brand-2">{request.peerFingerprint}</dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.2rem] py-[0.55rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Servix Version')}</dt>
            <dd className="text-ink">
              {request.peerAppVersion} · {t('Protocol v{v}', { v: request.peerProtocolVersion })}
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.2rem] py-[0.55rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Administrator Identity')}</dt>
            <dd className="flex items-center gap-[0.4rem] text-ink">
              {request.adminVerified && request.verifiedAdminEmail ? (
                <>
                  <ShieldCheck className="h-[0.9rem] w-[0.9rem] shrink-0 text-green" />
                  <span>{request.verifiedAdminEmail}</span>
                  <span className="rounded-[0.25rem] bg-green/15 px-[0.35rem] py-[0.05rem] text-[0.68rem] text-green">
                    {t('Verified')}
                  </span>
                </>
              ) : (
                <>
                  <ShieldAlert className="h-[0.9rem] w-[0.9rem] shrink-0 text-amber" />
                  <span className="text-ink-2">{t('Authenticated via one-time pairing code')}</span>
                </>
              )}
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.2rem] py-[0.55rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Connection Security')}</dt>
            <dd className="text-ink">
              {request.transportSecurity === 'https'
                ? t('HTTPS TLS + Ed25519 signature')
                : t('X25519 + AES-256-GCM encrypted envelope + Ed25519 signature')}
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.2rem] py-[0.55rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Requested At')}</dt>
            <dd className="text-ink">{new Date(request.createdAt).toLocaleString()}</dd>
          </div>
        </dl>

        <div>
          <p className="mb-[0.35rem] text-[0.78rem] font-medium text-ink-2">
            {t('Permissions to Grant to {name}', { name: request.peerDisplayName })}
          </p>
          <p className="mb-[0.45rem] text-[0.73rem] text-muted">
            {t('Approval grants read-only monitoring scopes below and never grants unrestricted remote shell or administrative access.')}
          </p>
          <div className="grid grid-cols-1 gap-[0.3rem] rounded-[0.45rem] border border-line bg-panel-2/40 p-[0.65rem]">
            {CONNECT_PHASE1_SCOPES.map((scope) => (
              <label key={scope} className="flex items-center gap-[0.5rem] text-[0.78rem] text-ink">
                <input
                  type="checkbox"
                  checked={grantedScopes.includes(scope)}
                  onChange={() => toggleScope(scope)}
                  className="accent-brand"
                />
                <span className="font-mono text-[0.72rem] text-brand-2">{scope}</span>
                <span className="text-ink-2">— {t(SCOPE_LABELS[scope] ?? scope)}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
