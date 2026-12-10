'use client';

import { CONNECT_ROLE_LABELS, CONNECT_SCOPES, type ConnectPeerView, type ConnectRoleLabel, type ConnectScope } from '@servix/types';
import { KeyRound, RefreshCw, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Dialog } from '@/components/form/dialog';
import { useMembers } from '@/features/settings/api/queries';
import { t, tk } from '@/lib/i18n';
import { useReconnectConnectPeer } from '../api/actions/use-reconnect-peer';
import { useRevokeConnectPeer } from '../api/actions/use-revoke-peer';
import { useRotatePeerCredentials } from '../api/actions/use-rotate-peer-credentials';
import { useUpdateConnectPeer } from '../api/actions/use-update-peer';
import { ServerRoleBadge } from './remote-banner';

const ROLE_OPTIONS: { value: ConnectRoleLabel; label: string }[] = [
  { value: 'production', label: tk('Production') },
  { value: 'development', label: tk('Development') },
  { value: 'staging', label: tk('Staging') },
  { value: 'backup', label: tk('Backup') },
  { value: 'custom', label: tk('Custom') },
];

export function PeerDetailsDialog({
  peer,
  canManage,
  onClose,
}: {
  peer: ConnectPeerView;
  canManage: boolean;
  onClose: () => void;
}) {
  const [displayName, setDisplayName] = useState(peer.displayName);
  const [roleLabel, setRoleLabel] = useState<ConnectRoleLabel | ''>(peer.roleLabel ?? '');
  const [customRoleLabel, setCustomRoleLabel] = useState(peer.customRoleLabel ?? '');
  const [inboundPermissions, setInboundPermissions] = useState<ConnectScope[]>(
    peer.inboundPermissions.filter((s): s is ConnectScope => (CONNECT_SCOPES as readonly string[]).includes(s)),
  );
  const [allowedUserIds, setAllowedUserIds] = useState<string[]>(peer.allowedUserIds ?? []);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const membersQ = useMembers();
  const nonAdminMembers = (membersQ.data ?? []).filter((m) => m.role === 'operator' || m.role === 'viewer');

  const updateMut = useUpdateConnectPeer();
  const reconnectMut = useReconnectConnectPeer();
  const rotateMut = useRotatePeerCredentials();
  const revokeMut = useRevokeConnectPeer();

  const toggleInbound = (scope: ConnectScope) => {
    setInboundPermissions((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  };

  const toggleUserAccess = (userId: string) => {
    setAllowedUserIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateMut.mutateAsync({
      id: peer.id,
      displayName: displayName.trim(),
      roleLabel: roleLabel ? (roleLabel as (typeof CONNECT_ROLE_LABELS)[number]) : null,
      customRoleLabel: roleLabel === 'custom' ? customRoleLabel.trim() || null : null,
      inboundPermissions,
      allowedUserIds,
    });
    onClose();
  };

  const errMsg =
    (updateMut.error instanceof Error ? updateMut.error.message : null) ??
    (reconnectMut.error instanceof Error ? reconnectMut.error.message : null) ??
    (rotateMut.error instanceof Error ? rotateMut.error.message : null) ??
    (revokeMut.error instanceof Error ? revokeMut.error.message : null);

  return (
    <>
      <Dialog
        title={peer.displayName}
        subtitle={peer.primaryAddress}
        width="42rem"
        onClose={onClose}
        footer={
          <>
            <button
              type="button"
              onClick={onClose}
              className="h-[2.2rem] rounded-[0.4rem] border border-line-strong px-[0.9rem] text-[0.82rem] text-ink-2 hover:text-white"
            >
              {t('Close')}
            </button>
            {canManage && (
              <button
                type="submit"
                form="peer-edit-form"
                disabled={updateMut.isPending || !displayName.trim()}
                className="h-[2.2rem] rounded-[0.4rem] bg-brand px-[1rem] text-[0.82rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
              >
                {updateMut.isPending ? t('Saving…') : t('Save Changes')}
              </button>
            )}
          </>
        }
      >
        <div className="space-y-[1rem]">
          {errMsg && (
            <div className="rounded-[0.45rem] border border-red/40 bg-red/10 px-[0.8rem] py-[0.55rem] text-[0.8rem] text-red">
              {errMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-[0.6rem] rounded-[0.5rem] border border-line bg-panel-2/60 px-[0.85rem] py-[0.65rem]">
            <div className="flex items-center gap-[0.55rem]">
              <span
                className={`h-[0.6rem] w-[0.6rem] rounded-full ${
                  peer.availabilityStatus === 'online' ? 'bg-green' : 'bg-red'
                }`}
              />
              <span className="text-[0.84rem] font-medium text-white uppercase">{peer.trustStatus}</span>
              <span className="text-[0.78rem] text-ink-2">· {peer.availabilityStatus}</span>
              <ServerRoleBadge roleLabel={peer.roleLabel} customRoleLabel={peer.customRoleLabel} />
            </div>
            <div className="flex flex-wrap gap-[0.4rem]">
              {peer.trustStatus === 'trusted' && (
                <button
                  type="button"
                  disabled={reconnectMut.isPending}
                  onClick={() => void reconnectMut.mutateAsync(peer.id)}
                  className="inline-flex h-[1.95rem] items-center gap-[0.35rem] rounded-[0.35rem] border border-line-strong px-[0.65rem] text-[0.75rem] text-ink hover:border-brand/60 hover:text-white"
                >
                  <RefreshCw className={`h-[0.8rem] w-[0.8rem] ${reconnectMut.isPending ? 'animate-spin' : ''}`} />
                  {t('Reconnect')}
                </button>
              )}
              {canManage && peer.trustStatus === 'trusted' && (
                <>
                  <button
                    type="button"
                    disabled={rotateMut.isPending}
                    onClick={() => void rotateMut.mutateAsync(peer.id)}
                    className="inline-flex h-[1.95rem] items-center gap-[0.35rem] rounded-[0.35rem] border border-line-strong px-[0.65rem] text-[0.75rem] text-ink hover:border-brand/60 hover:text-white"
                  >
                    <KeyRound className="h-[0.8rem] w-[0.8rem]" />
                    {rotateMut.isPending ? t('Rotating…') : t('Rotate Credentials')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRevoke(true)}
                    className="inline-flex h-[1.95rem] items-center gap-[0.35rem] rounded-[0.35rem] border border-red/40 px-[0.65rem] text-[0.75rem] text-red hover:bg-red/10"
                  >
                    <ShieldOff className="h-[0.8rem] w-[0.8rem]" />
                    {t('Revoke')}
                  </button>
                </>
              )}
            </div>
          </div>

          <dl className="divide-y divide-line-soft rounded-[0.5rem] border border-line bg-panel-2/40 px-[0.85rem] text-[0.78rem]">
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Connection ID')}</dt>
              <dd className="break-all font-mono text-ink">{peer.id}</dd>
            </div>
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Installation ID')}</dt>
              <dd className="break-all font-mono text-ink">{peer.peerInstallationId}</dd>
            </div>
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Identity Fingerprint')}</dt>
              <dd className="break-all font-mono text-brand-2">{peer.fingerprint}</dd>
            </div>
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Known Addresses')}</dt>
              <dd className="break-all font-mono text-ink">{peer.knownAddresses.join(', ') || peer.primaryAddress}</dd>
            </div>
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Version & Protocol')}</dt>
              <dd className="text-ink">
                Servix {peer.appVersion} · v{peer.protocolVersion} · {t('Credential v{v}', { v: peer.credentialVersion })}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Connected At')}</dt>
              <dd className="text-ink">{new Date(peer.connectedAt).toLocaleString()}</dd>
            </div>
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Last Communication')}</dt>
              <dd className="text-ink">
                {peer.lastSeenAt
                  ? `${new Date(peer.lastSeenAt).toLocaleString()}${peer.lastLatencyMs != null ? ` (${peer.lastLatencyMs} ms)` : ''}`
                  : '—'}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-ink-2">{t('Permissions Granted to Us')}</dt>
              <dd className="font-mono text-ink">{peer.outboundPermissions.join(', ') || '—'}</dd>
            </div>
            {peer.lastError && (
              <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="text-ink-2">{t('Last Error')}</dt>
                <dd className="text-red">{peer.lastError}</dd>
              </div>
            )}
          </dl>

          {canManage && (
            <form id="peer-edit-form" onSubmit={(e) => void handleSave(e)} className="space-y-[0.8rem]">
              <div className="grid grid-cols-1 gap-[0.7rem] sm:grid-cols-2">
                <div>
                  <label className="mb-[0.25rem] block text-[0.76rem] text-ink-2">{t('Display Label')}</label>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] text-[0.82rem] text-ink outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="mb-[0.25rem] block text-[0.76rem] text-ink-2">{t('Environment Role')}</label>
                  <select
                    value={roleLabel}
                    onChange={(e) => setRoleLabel(e.target.value as ConnectRoleLabel | '')}
                    className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] text-[0.82rem] text-ink outline-none focus:border-brand"
                  >
                    <option value="">{t('None')}</option>
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {t(r.label)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {roleLabel === 'custom' && (
                <div>
                  <label className="mb-[0.25rem] block text-[0.76rem] text-ink-2">{t('Custom Role Label')}</label>
                  <input
                    value={customRoleLabel}
                    onChange={(e) => setCustomRoleLabel(e.target.value)}
                    placeholder="Edge / Compute Node"
                    className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] text-[0.82rem] text-ink outline-none focus:border-brand"
                  />
                </div>
              )}

              <div>
                <p className="mb-[0.3rem] text-[0.76rem] font-medium text-ink-2">
                  {t('Inbound Permissions (what {name} may read from this server)', { name: peer.displayName })}
                </p>
                <div className="grid grid-cols-1 gap-[0.25rem] rounded-[0.45rem] border border-line bg-panel-2/40 p-[0.6rem] sm:grid-cols-2">
                  {CONNECT_SCOPES.map((s) => (
                    <label key={s} className="flex items-center gap-[0.45rem] text-[0.78rem] text-ink">
                      <input
                        type="checkbox"
                        checked={inboundPermissions.includes(s)}
                        onChange={() => toggleInbound(s)}
                        className="accent-brand"
                      />
                      <span className="font-mono text-[0.74rem]">{s}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-[0.15rem] text-[0.76rem] font-medium text-ink-2">
                  {t('User Access (Operators & Viewers)')}
                </p>
                <p className="mb-[0.35rem] text-[0.72rem] text-muted">
                  {t('Administrators always have access. Operators and viewers can only switch to {name} when explicitly granted here.', {
                    name: peer.displayName,
                  })}
                </p>
                {nonAdminMembers.length === 0 ? (
                  <p className="rounded-[0.45rem] border border-line bg-panel-2/40 px-[0.65rem] py-[0.5rem] text-[0.74rem] text-muted">
                    {t('No operator or viewer accounts exist in this workspace.')}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-[0.3rem] rounded-[0.45rem] border border-line bg-panel-2/40 p-[0.6rem] sm:grid-cols-2">
                    {nonAdminMembers.map((m) => (
                      <label key={m.userId} className="flex items-center gap-[0.45rem] text-[0.78rem] text-ink">
                        <input
                          type="checkbox"
                          checked={allowedUserIds.includes(m.userId)}
                          onChange={() => toggleUserAccess(m.userId)}
                          className="accent-brand"
                        />
                        <span className="truncate">{m.name}</span>
                        <span className="shrink-0 rounded-[0.25rem] bg-panel-3 px-[0.35rem] py-[0.05rem] text-[0.66rem] text-ink-2 uppercase">
                          {m.role}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </form>
          )}
        </div>
      </Dialog>

      {confirmRevoke && (
        <ConfirmDialog
          title={t('Revoke Connection')}
          body={t('Revoke trust for {name}? Access is blocked immediately on this server, even if {name} is offline.', {
            name: peer.displayName,
          })}
          confirm={t('Revoke Connection')}
          onClose={() => setConfirmRevoke(false)}
          onConfirm={() => revokeMut.mutateAsync(peer.id).then(() => onClose())}
        />
      )}
    </>
  );
}
