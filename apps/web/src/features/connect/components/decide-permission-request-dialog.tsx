// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import {
  CONNECT_SCOPE_CATALOG,
  CONNECT_WRITE_OR_STREAM_SCOPES,
  type ConnectPermissionRequestView,
  type ConnectScope,
} from '@servix/types';
import { Check, ShieldAlert, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { useMembers } from '@/features/settings/api/queries';
import { t } from '@/lib/i18n';
import { useDecidePermissionRequest } from '../api/actions/use-decide-permission-request';

const WRITE_SET = new Set<string>(CONNECT_WRITE_OR_STREAM_SCOPES);

export function DecidePermissionRequestDialog({
  request,
  currentDelegatedUserId,
  onClose,
}: {
  request: ConnectPermissionRequestView;
  currentDelegatedUserId: string | null;
  onClose: () => void;
}) {
  const validRequested = useMemo(
    () =>
      request.requestedScopes.filter((s): s is ConnectScope =>
        CONNECT_SCOPE_CATALOG.some((c) => c.scope === s),
      ),
    [request.requestedScopes],
  );
  const [selected, setSelected] = useState<ConnectScope[]>(validRequested);
  const membersQ = useMembers();
  const members = membersQ.data ?? [];
  const defaultDelegate = useMemo(
    () => currentDelegatedUserId ?? members.find((m) => m.role === 'owner' || m.role === 'admin')?.userId ?? '',
    [currentDelegatedUserId, members],
  );
  const [delegatedUserId, setDelegatedUserId] = useState(defaultDelegate);
  const [note, setNote] = useState('');

  const decideMut = useDecidePermissionRequest();

  const toggleScope = (scope: ConnectScope) => {
    setSelected((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  };

  const needsDelegation = selected.some((s) => WRITE_SET.has(s));
  const resolvedDelegate = delegatedUserId || defaultDelegate;
  const isPartial = selected.length > 0 && selected.length < validRequested.length;

  const submitDecision = async (decision: 'approve' | 'partial' | 'reject') => {
    await decideMut.mutateAsync({
      id: request.id,
      decision,
      ...(decision !== 'reject'
        ? {
            grantedScopes: selected,
            ...(resolvedDelegate ? { delegatedUserId: resolvedDelegate } : {}),
          }
        : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    onClose();
  };

  return (
    <Dialog
      title={t('Review Permission Request')}
      subtitle={t('{name} is requesting additional capabilities on this server.', {
        name: request.peerDisplayName,
      })}
      width="44rem"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            disabled={decideMut.isPending}
            onClick={() => void submitDecision('reject')}
            className="inline-flex h-[2.2rem] items-center gap-[0.35rem] rounded-[0.4rem] border border-red/40 px-[0.9rem] text-[0.82rem] text-red hover:bg-red/10 disabled:opacity-50"
          >
            <X className="h-[0.9rem] w-[0.9rem]" />
            {t('Reject')}
          </button>
          <button
            type="button"
            disabled={decideMut.isPending || selected.length === 0 || (needsDelegation && !resolvedDelegate)}
            onClick={() => void submitDecision(isPartial ? 'partial' : 'approve')}
            className="inline-flex h-[2.2rem] items-center gap-[0.35rem] rounded-[0.4rem] bg-brand px-[1rem] text-[0.82rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
          >
            <Check className="h-[0.9rem] w-[0.9rem]" />
            {isPartial
              ? t('Partially Approve ({count})', { count: selected.length })
              : t('Approve ({count})', { count: selected.length })}
          </button>
        </>
      }
    >
      <div className="space-y-[0.9rem]">
        {decideMut.error instanceof Error && (
          <div className="rounded-[0.45rem] border border-red/40 bg-red/10 px-[0.8rem] py-[0.55rem] text-[0.8rem] text-red">
            {decideMut.error.message}
          </div>
        )}

        <dl className="divide-y divide-line-soft rounded-[0.5rem] border border-line bg-panel-2/40 px-[0.85rem] text-[0.8rem]">
          <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Requesting Server')}</dt>
            <dd className="font-semibold text-white">{request.peerDisplayName}</dd>
          </div>
          <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
            <dt className="text-ink-2">{t('Requested Level')}</dt>
            <dd className="font-mono text-brand-2 uppercase">{request.requestedAccessLevel}</dd>
          </div>
          {request.requestedByEmail && (
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Origin Requester')}</dt>
              <dd className="text-ink">
                {request.requestedByName ? `${request.requestedByName} (${request.requestedByEmail})` : request.requestedByEmail}
              </dd>
            </div>
          )}
          {request.reason && (
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Reason')}</dt>
              <dd className="text-ink">{request.reason}</dd>
            </div>
          )}
        </dl>

        <div>
          <label className="mb-[0.25rem] block text-[0.76rem] font-medium text-ink-2">
            {t('Delegated Account on This Server')}
          </label>
          <p className="mb-[0.3rem] text-[0.72rem] text-muted">
            {t('All approved operations run under this local account’s role, area permissions, and audit identity.')}
          </p>
          <select
            value={resolvedDelegate}
            onChange={(e) => setDelegatedUserId(e.target.value)}
            className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] text-[0.82rem] text-ink outline-none focus:border-brand"
          >
            <option value="">{t('Select an account…')}</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name} ({m.email}) · {m.role}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p className="mb-[0.3rem] text-[0.76rem] font-medium text-ink-2">
            {t('Select Capabilities to Approve (uncheck any for partial approval)')}
          </p>
          <div className="max-h-[15rem] space-y-[0.25rem] overflow-y-auto rounded-[0.45rem] border border-line bg-panel-2/40 p-[0.6rem]">
            {validRequested.map((scope) => {
              const info = CONNECT_SCOPE_CATALOG.find((c) => c.scope === scope);
              return (
                <label key={scope} className="flex items-start gap-[0.45rem] text-[0.76rem] text-ink">
                  <input
                    type="checkbox"
                    checked={selected.includes(scope)}
                    onChange={() => toggleScope(scope)}
                    className="mt-[0.15rem] accent-brand"
                  />
                  <span>
                    <span className="font-mono text-brand-2">{scope}</span>
                    {info && <span className="text-ink-2"> — {t(info.label)}</span>}
                    {info?.risk === 'privileged' && (
                      <ShieldAlert className="ml-[0.3rem] inline h-[0.75rem] w-[0.75rem] text-amber" />
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-[0.25rem] block text-[0.76rem] text-ink-2">{t('Decision Note (optional)')}</label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] text-[0.82rem] text-ink outline-none focus:border-brand"
          />
        </div>
      </div>
    </Dialog>
  );
}
