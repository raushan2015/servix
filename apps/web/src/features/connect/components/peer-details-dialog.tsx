// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import {
  CONNECT_FULL_ADMIN_SCOPES,
  CONNECT_READ_ONLY_SCOPES,
  CONNECT_ROLE_LABELS,
  CONNECT_SCOPE_CATALOG,
  CONNECT_SCOPES,
  CONNECT_WRITE_OR_STREAM_SCOPES,
  type ConnectPeerView,
  type ConnectRoleLabel,
  type ConnectScope,
} from '@servix/types';
import { KeyRound, RefreshCw, ShieldCheck, ShieldOff } from 'lucide-react';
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
import { RequestPermissionsDialog } from './request-permissions-dialog';

const WRITE_SET = new Set<string>(CONNECT_WRITE_OR_STREAM_SCOPES);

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
  const [delegatedUserId, setDelegatedUserId] = useState<string>(peer.delegatedUserId ?? '');
  const [allowedUserIds, setAllowedUserIds] = useState<string[]>(peer.allowedUserIds ?? []);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [openUpgrade, setOpenUpgrade] = useState(false);

  const membersQ = useMembers();
  const allMembers = membersQ.data ?? [];
  const nonAdminMembers = allMembers.filter((m) => m.role === 'operator' || m.role === 'viewer');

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

  const needsDelegation = inboundPermissions.some((s) => WRITE_SET.has(s));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateMut.mutateAsync({
      id: peer.id,
      displayName: displayName.trim(),
      roleLabel: roleLabel ? (roleLabel as (typeof CONNECT_ROLE_LABELS)[number]) : null,
      customRoleLabel: roleLabel === 'custom' ? customRoleLabel.trim() || null : null,
      inboundPermissions,
      delegatedUserId: delegatedUserId ? delegatedUserId : null,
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
              <dt className="text-ink-2">{t('Access Granted to Us')}</dt>
              <dd className="space-y-[0.25rem]">
                <div className="flex flex-wrap items-center gap-[0.45rem]">
                  <span className="rounded-[0.25rem] bg-brand/15 px-[0.4rem] py-[0.05rem] text-[0.7rem] font-semibold text-brand-2 uppercase">
                    {peer.outboundAccessLevel}
                  </span>
                  <span className="text-ink-2">
                    ({t('{count} scopes', { count: peer.outboundPermissions.length })})
                  </span>
                  {peer.trustStatus === 'trusted' && peer.supportsRemoteAdmin && (
                    <button
                      type="button"
                      onClick={() => setOpenUpgrade(true)}
                      className="inline-flex h-[1.65rem] items-center gap-[0.3rem] rounded-[0.3rem] border border-brand/40 bg-brand/15 px-[0.55rem] text-[0.71rem] font-medium text-white hover:bg-brand/25"
                    >
                      <ShieldCheck className="h-[0.75rem] w-[0.75rem]" />
                      {t('Request Permissions')}
                    </button>
                  )}
                </div>
                <div className="break-all font-mono text-[0.72rem] text-ink">
                  {peer.outboundPermissions.join(', ') || '—'}
                </div>
              </dd>
            </div>
            {peer.delegatedUserEmail && (
              <div className="grid grid-cols-1 gap-[0.2rem] py-[0.45rem] sm:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="text-ink-2">{t('Delegated Account')}</dt>
                <dd className="text-ink">
                  {peer.delegatedUserName ? `${peer.delegatedUserName} (${peer.delegatedUserEmail})` : peer.delegatedUserEmail}
                </dd>
              </div>
            )}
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
                <div className="mb-[0.35rem] flex flex-wrap items-center justify-between gap-[0.4rem]">
                  <p className="text-[0.76rem] font-medium text-ink-2">
                    {t('Inbound Permissions (what {name} may do on this server)', { name: peer.displayName })}
                  </p>
                  <div className="flex flex-wrap gap-[0.3rem]">
                    <button
                      type="button"
                      onClick={() => setInboundPermissions([...CONNECT_READ_ONLY_SCOPES])}
                      className="rounded-[0.3rem] border border-line-strong px-[0.45rem] py-[0.12rem] text-[0.7rem] text-ink-2 hover:text-white"
                    >
                      {t('Read-Only')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInboundPermissions([...CONNECT_FULL_ADMIN_SCOPES])}
                      className="rounded-[0.3rem] border border-amber/40 bg-amber/10 px-[0.45rem] py-[0.12rem] text-[0.7rem] text-amber hover:bg-amber/20"
                    >
                      {t('Full Administration')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInboundPermissions([])}
                      className="rounded-[0.3rem] border border-line-strong px-[0.45rem] py-[0.12rem] text-[0.7rem] text-red hover:bg-red/10"
                    >
                      {t('Clear All')}
                    </button>
                  </div>
                </div>
                <div className="max-h-[14rem] space-y-[0.55rem] overflow-y-auto rounded-[0.45rem] border border-line bg-panel-2/40 p-[0.65rem]">
                  {Array.from(new Set(CONNECT_SCOPE_CATALOG.map((c) => c.group))).map((group) => (
                    <div key={group} className="space-y-[0.2rem]">
                      <div className="text-[0.68rem] font-semibold tracking-[0.04em] text-brand-2 uppercase">
                        {t(group)}
                      </div>
                      <div className="grid grid-cols-1 gap-[0.22rem] sm:grid-cols-2">
                        {CONNECT_SCOPE_CATALOG.filter((c) => c.group === group).map((item) => (
                          <label key={item.scope} className="flex items-center gap-[0.45rem] text-[0.75rem] text-ink">
                            <input
                              type="checkbox"
                              checked={inboundPermissions.includes(item.scope)}
                              onChange={() => toggleInbound(item.scope)}
                              className="accent-brand"
                            />
                            <span className="truncate font-mono text-[0.72rem]">{item.scope}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-[0.15rem] block text-[0.76rem] font-medium text-ink-2">
                  {t('Delegated Local Account (for inbound remote operations)')}
                </label>
                <p className="mb-[0.3rem] text-[0.71rem] text-muted">
                  {t('Required whenever inbound write or terminal scopes are enabled. Remote actions are constrained by this user’s local role and server areas.')}
                </p>
                <select
                  value={delegatedUserId}
                  onChange={(e) => setDelegatedUserId(e.target.value)}
                  className="h-[2.2rem] w-full rounded-[0.4rem] border border-line bg-field px-[0.7rem] text-[0.8rem] text-ink outline-none focus:border-brand"
                >
                  <option value="">{t('None (read-only baseline only)')}</option>
                  {allMembers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name} ({m.email}) · {m.role}
                    </option>
                  ))}
                </select>
                {needsDelegation && !delegatedUserId && (
                  <p className="mt-[0.3rem] text-[0.74rem] text-amber">
                    {t('Select a delegated account above before saving administrative permissions.')}
                  </p>
                )}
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

      {openUpgrade && (
        <RequestPermissionsDialog peer={peer} onClose={() => setOpenUpgrade(false)} />
      )}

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
