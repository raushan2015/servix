// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import {
  CONNECT_FULL_ADMIN_SCOPES,
  CONNECT_READ_ONLY_SCOPES,
  CONNECT_SCOPE_CATALOG,
  type ConnectAccessLevel,
  type ConnectPeerView,
  type ConnectScope,
} from '@servix/types';
import { Send, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { t, tk } from '@/lib/i18n';
import { useCreatePermissionRequest } from '../api/actions/use-create-permission-request';

const PRESETS: { id: ConnectAccessLevel; label: string; hint: string }[] = [
  { id: 'read_only', label: tk('Read-Only Access'), hint: tk('Monitoring & inspection across all resources') },
  { id: 'custom', label: tk('Custom Capabilities'), hint: tk('Choose individual management scopes') },
  { id: 'full_admin', label: tk('Full Administration'), hint: tk('All supported capabilities (subject to remote authorization)') },
];

export function RequestPermissionsDialog({
  peer,
  onClose,
}: {
  peer: ConnectPeerView;
  onClose: () => void;
}) {
  const [accessLevel, setAccessLevel] = useState<ConnectAccessLevel>('custom');
  const [selected, setSelected] = useState<ConnectScope[]>(() => {
    const existing = peer.outboundPermissions.filter((s): s is ConnectScope =>
      CONNECT_SCOPE_CATALOG.some((c) => c.scope === s),
    );
    return existing.length ? existing : ['monitoring:read'];
  });
  const [reason, setReason] = useState('');

  const createMut = useCreatePermissionRequest();

  const applyPreset = (level: ConnectAccessLevel) => {
    setAccessLevel(level);
    if (level === 'read_only') setSelected([...CONNECT_READ_ONLY_SCOPES]);
    else if (level === 'full_admin') setSelected([...CONNECT_FULL_ADMIN_SCOPES]);
  };

  const toggleScope = (scope: ConnectScope) => {
    setAccessLevel('custom');
    setSelected((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  };

  const groups = Array.from(new Set(CONNECT_SCOPE_CATALOG.map((c) => c.group)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await createMut.mutateAsync({
      peerId: peer.id,
      accessLevel,
      requestedScopes: selected,
      reason: reason.trim() || undefined,
    });
    onClose();
  };

  return (
    <Dialog
      title={t('Request Permissions on {name}', { name: peer.displayName })}
      subtitle={t('The destination server administrator must explicitly review and approve requested capabilities.')}
      width="46rem"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="h-[2.2rem] rounded-[0.4rem] border border-line-strong px-[0.9rem] text-[0.82rem] text-ink-2 hover:text-white"
          >
            {t('Cancel')}
          </button>
          <button
            type="submit"
            form="request-perms-form"
            disabled={createMut.isPending || selected.length === 0}
            className="inline-flex h-[2.2rem] items-center gap-[0.4rem] rounded-[0.4rem] bg-brand px-[1rem] text-[0.82rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
          >
            <Send className="h-[0.85rem] w-[0.85rem]" />
            {createMut.isPending ? t('Sending…') : t('Send Request ({count})', { count: selected.length })}
          </button>
        </>
      }
    >
      <form id="request-perms-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-[0.9rem]">
        {createMut.error instanceof Error && (
          <div className="rounded-[0.45rem] border border-red/40 bg-red/10 px-[0.8rem] py-[0.55rem] text-[0.8rem] text-red">
            {createMut.error.message}
          </div>
        )}

        <div>
          <p className="mb-[0.35rem] text-[0.76rem] font-medium text-ink-2">{t('Access Level Preset')}</p>
          <div className="grid grid-cols-1 gap-[0.45rem] sm:grid-cols-3">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`rounded-[0.45rem] border p-[0.6rem] text-left transition-colors ${
                  accessLevel === p.id
                    ? 'border-brand bg-brand/15 text-white'
                    : 'border-line bg-panel-2/40 text-ink-2 hover:border-line-strong'
                }`}
              >
                <div className="flex items-center gap-[0.35rem] text-[0.8rem] font-semibold">
                  {p.id === 'full_admin' && <ShieldCheck className="h-[0.85rem] w-[0.85rem] text-amber" />}
                  {t(p.label)}
                </div>
                <p className="mt-[0.15rem] text-[0.71rem] text-muted">{t(p.hint)}</p>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-[0.25rem] block text-[0.76rem] text-ink-2">{t('Reason (optional)')}</label>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('e.g., Manage Docker stacks and restart web services')}
            maxLength={500}
            className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] text-[0.82rem] text-ink outline-none focus:border-brand"
          />
        </div>

        <div className="max-h-[20rem] space-y-[0.7rem] overflow-y-auto rounded-[0.5rem] border border-line bg-panel-2/40 p-[0.75rem]">
          {groups.map((group) => (
            <div key={group} className="space-y-[0.3rem]">
              <h4 className="text-[0.74rem] font-semibold tracking-[0.04em] text-brand-2 uppercase">
                {t(group)}
              </h4>
              <div className="grid grid-cols-1 gap-[0.25rem] sm:grid-cols-2">
                {CONNECT_SCOPE_CATALOG.filter((c) => c.group === group).map((item) => (
                  <label
                    key={item.scope}
                    className="flex items-start gap-[0.45rem] rounded-[0.35rem] border border-line-soft/60 bg-panel/60 px-[0.55rem] py-[0.4rem] text-[0.76rem]"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(item.scope)}
                      onChange={() => toggleScope(item.scope)}
                      className="mt-[0.15rem] accent-brand"
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-[0.3rem] font-medium text-white">
                        {t(item.label)}
                        {item.risk === 'privileged' && (
                          <span className="rounded-[0.2rem] bg-amber/15 px-[0.28rem] py-[0.02rem] text-[0.62rem] font-semibold text-amber uppercase">
                            {t('Privileged')}
                          </span>
                        )}
                      </span>
                      <span className="block font-mono text-[0.68rem] text-muted">{item.scope}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </form>
    </Dialog>
  );
}
