// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type {
  ConnectDiscoveredServer,
  ConnectPeerView,
  ConnectPermissionRequestView,
  ConnectRequestView,
} from '@servix/types';
import {
  ArrowRightLeft,
  CheckCircle2,
  Compass,
  History,
  Inbox,
  KeyRound,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sliders,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { t, tk } from '@/lib/i18n';
import { useActiveServer } from '../active-server-context';
import { useCancelConnectionRequest } from '../api/actions/use-cancel-request';
import { useCancelPermissionRequest } from '../api/actions/use-cancel-permission-request';
import { useReconnectConnectPeer } from '../api/actions/use-reconnect-peer';
import { useRevokeConnectPeer } from '../api/actions/use-revoke-peer';
import {
  useConnectEvents,
  useConnectIdentity,
  useConnectPeers,
  useConnectPermissionRequests,
  useConnectRequests,
} from '../api/queries';
import { ConnectDiscoverTab } from './connect-discover-tab';
import { ConnectHistoryTab } from './connect-history-tab';
import { ConnectIdentityTab } from './connect-identity-tab';
import { DecidePermissionRequestDialog } from './decide-permission-request-dialog';
import { IncomingRequestDialog } from './incoming-request-dialog';
import { PeerDetailsDialog } from './peer-details-dialog';
import { ServerRoleBadge } from './remote-banner';
import { RequestPermissionsDialog } from './request-permissions-dialog';

type ConnectTab = 'servers' | 'discover' | 'requests' | 'history' | 'identity';

const TABS: { id: ConnectTab; label: string }[] = [
  { id: 'servers', label: tk('Connected Servers') },
  { id: 'discover', label: tk('Discover Servers') },
  { id: 'requests', label: tk('Connection Requests') },
  { id: 'history', label: tk('Connection History') },
  { id: 'identity', label: tk('Identity & Settings') },
];

export function ServixConnectView() {
  const router = useRouter();
  const params = useSearchParams();
  const urlTab = params.get('tab') as ConnectTab | null;
  const [pickedTab, setTab] = useState<ConnectTab | null>(null);
  const activeTab: ConnectTab = pickedTab ?? (urlTab && TABS.some((x) => x.id === urlTab) ? urlTab : 'servers');

  const {
    canConnectRead,
    canConnectRequest,
    canConnectApprove,
    canConnectManage,
    selectServer,
    openAddServer,
    clearPeerCache,
  } = useActiveServer();

  const identityQ = useConnectIdentity(canConnectRead);
  const peersQ = useConnectPeers(canConnectRead);
  const requestsQ = useConnectRequests(canConnectRead);
  const permRequestsQ = useConnectPermissionRequests(canConnectRead);
  const eventsQ = useConnectEvents(50, canConnectRead);

  const cancelMut = useCancelConnectionRequest();
  const cancelPermMut = useCancelPermissionRequest();
  const reconnectMut = useReconnectConnectPeer();
  const revokeMut = useRevokeConnectPeer();

  const [inspectPeer, setInspectPeer] = useState<ConnectPeerView | null>(null);
  const [upgradePeer, setUpgradePeer] = useState<ConnectPeerView | null>(null);
  const [reviewRequest, setReviewRequest] = useState<ConnectRequestView | null>(null);
  const [reviewPermRequest, setReviewPermRequest] = useState<ConnectPermissionRequestView | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ConnectPeerView | null>(null);

  if (!canConnectRead) {
    return (
      <div className="rounded-card border border-line bg-panel p-[1.5rem] text-[0.86rem] text-ink-2">
        {t('Servix Connect is available only to members of the workspace that owns this server.')}
      </div>
    );
  }

  const peers = peersQ.data ?? [];
  const requests = requestsQ.data ?? [];
  const permRequests = permRequestsQ.data ?? [];
  const incomingPending = requests.filter((r) => r.direction === 'incoming' && r.status === 'pending_approval');
  const incomingPermPending = permRequests.filter((r) => r.direction === 'incoming' && r.status === 'pending_approval');
  const outgoing = requests.filter((r) => r.direction === 'outgoing');
  const outgoingPerm = permRequests.filter((r) => r.direction === 'outgoing');
  const incomingHistory = requests.filter((r) => r.direction === 'incoming' && r.status !== 'pending_approval');

  const handleConnectDiscovered = (srv: ConnectDiscoveredServer) => {
    const ip = srv.addresses[0] ?? srv.hostname;
    openAddServer({ address: srv.tls ? `https://${ip}` : ip, port: srv.port });
  };

  return (
    <div className="space-y-[1rem]">
      {identityQ.data?.cloneDetected && (
        <div className="flex flex-wrap items-center justify-between gap-[0.6rem] rounded-card border border-red/45 bg-red/10 px-[1rem] py-[0.75rem]">
          <div className="flex items-center gap-[0.6rem] text-[0.82rem] text-white">
            <ShieldAlert className="h-[1.1rem] w-[1.1rem] shrink-0 text-red" />
            <span>{t('Cloned installation detected — reset your Servix Connect identity in Identity & Settings.')}</span>
          </div>
          <button
            type="button"
            onClick={() => setTab('identity')}
            className="rounded-[0.35rem] bg-red px-[0.7rem] py-[0.3rem] text-[0.76rem] font-medium text-white"
          >
            {t('Review Identity')}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-[0.75rem] rounded-card border border-line bg-panel p-[1rem]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-[0.55rem]">
            <h2 className="text-[1rem] font-semibold text-white">
              {identityQ.data?.displayName ?? t('This Server')}
            </h2>
            {identityQ.data && (
              <ServerRoleBadge
                roleLabel={identityQ.data.roleLabel}
                customRoleLabel={identityQ.data.customRoleLabel}
              />
            )}
            <span className="rounded-[0.3rem] bg-green/15 px-[0.45rem] py-[0.1rem] text-[0.68rem] font-medium text-green">
              {t('Local installation')}
            </span>
          </div>
          <p className="mt-[0.2rem] break-all font-mono text-[0.74rem] text-ink-2">
            {identityQ.data
              ? `${t('Fingerprint')}: ${identityQ.data.fingerprint}`
              : t('Loading cryptographic identity…')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-[0.5rem]">
          <button
            type="button"
            onClick={() => setTab('discover')}
            className="inline-flex h-[2.1rem] items-center gap-[0.4rem] rounded-[0.4rem] border border-line-strong bg-panel-2 px-[0.85rem] text-[0.8rem] text-ink hover:border-brand/60 hover:text-white"
          >
            <Compass className="h-[0.9rem] w-[0.9rem] text-brand-2" />
            {t('Discover Servers')}
          </button>
          {canConnectRequest && (
            <button
              type="button"
              onClick={() => openAddServer()}
              className="inline-flex h-[2.1rem] items-center gap-[0.4rem] rounded-[0.4rem] bg-brand px-[0.95rem] text-[0.8rem] font-medium text-white hover:bg-brand/90"
            >
              <Plus className="h-[0.9rem] w-[0.9rem]" />
              {t('Add Server')}
            </button>
          )}
        </div>
      </div>

      <div role="tablist" className="flex flex-wrap gap-[0.4rem] border-b border-line pb-[0.6rem]">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          const badge =
            tab.id === 'requests' && incomingPending.length + incomingPermPending.length > 0
              ? incomingPending.length + incomingPermPending.length
              : tab.id === 'servers'
                ? peers.filter((p) => p.trustStatus === 'trusted').length
                : 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(tab.id)}
              className={`inline-flex h-[2.1rem] items-center gap-[0.45rem] rounded-[0.4rem] border px-[0.85rem] text-[0.8rem] transition-colors ${
                active
                  ? 'border-brand/60 bg-nav-pill font-medium text-white'
                  : 'border-transparent text-ink-2 hover:bg-white/5 hover:text-white'
              }`}
            >
              {tab.id === 'servers' && <Server className="h-[0.88rem] w-[0.88rem]" />}
              {tab.id === 'discover' && <Compass className="h-[0.88rem] w-[0.88rem]" />}
              {tab.id === 'requests' && <Inbox className="h-[0.88rem] w-[0.88rem]" />}
              {tab.id === 'history' && <History className="h-[0.88rem] w-[0.88rem]" />}
              {tab.id === 'identity' && <KeyRound className="h-[0.88rem] w-[0.88rem]" />}
              <span>{t(tab.label)}</span>
              {badge > 0 && (
                <span
                  className={`rounded-full px-[0.42rem] py-[0.04rem] text-[0.68rem] font-semibold ${
                    tab.id === 'requests' ? 'bg-amber/20 text-amber' : 'bg-panel-3 text-ink-2'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'servers' && (
        <div className="space-y-[0.8rem]">
          {peers.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-line-strong py-[3rem] text-center">
              <Server className="h-[2.1rem] w-[2.1rem] text-muted" />
              <p className="mt-[0.75rem] text-[0.94rem] font-medium text-white">
                {t('No connected Servix servers yet')}
              </p>
              <p className="mt-[0.25rem] max-w-[32rem] text-[0.8rem] text-ink-2">
                {t('Discover Servix installations on your local network or add one by IP address, hostname, or URL to monitor multiple independent servers from one interface.')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-[0.85rem] lg:grid-cols-2">
              {peers.map((peer) => {
                const online = peer.trustStatus === 'trusted' && peer.availabilityStatus === 'online';
                return (
                  <div
                    key={peer.id}
                    className="flex flex-col justify-between gap-[0.85rem] rounded-card border border-line bg-panel p-[1rem]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-[0.5rem]">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-[0.45rem]">
                            <span
                              className={`h-[0.55rem] w-[0.55rem] shrink-0 rounded-full ${
                                peer.trustStatus === 'revoked'
                                  ? 'bg-muted'
                                  : online
                                    ? 'bg-green shadow-[0_0_0.35rem_#17e67f]'
                                    : peer.availabilityStatus === 'reconnecting'
                                      ? 'bg-amber'
                                      : 'bg-red'
                              }`}
                            />
                            <h3 className="truncate text-[0.95rem] font-semibold text-white">{peer.displayName}</h3>
                            <ServerRoleBadge roleLabel={peer.roleLabel} customRoleLabel={peer.customRoleLabel} />
                          </div>
                          <p className="mt-[0.2rem] truncate font-mono text-[0.74rem] text-ink-2">
                            {peer.primaryAddress}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-[0.3rem] px-[0.45rem] py-[0.12rem] text-[0.68rem] font-medium uppercase ${
                            peer.trustStatus === 'revoked'
                              ? 'bg-panel-3 text-muted'
                              : online
                                ? 'bg-green/15 text-green'
                                : 'bg-red/15 text-red'
                          }`}
                        >
                          {peer.trustStatus === 'revoked' ? t('Revoked') : peer.availabilityStatus}
                        </span>
                      </div>

                      <div className="mt-[0.7rem] space-y-[0.25rem] text-[0.75rem] text-ink-2">
                        <p>
                          Servix {peer.appVersion} · {t('Protocol v{v}', { v: peer.protocolVersion })}
                          {peer.lastLatencyMs != null && online ? ` · ${peer.lastLatencyMs} ms` : ''}
                        </p>
                        <p className="truncate font-mono text-[0.71rem] text-muted">
                          {t('Fingerprint')}: {peer.fingerprint}
                        </p>
                        <p className="text-muted">
                          {t('Access granted to us')}: {peer.outboundPermissions.join(', ') || '—'}
                        </p>
                        {peer.lastError && peer.trustStatus === 'trusted' && (
                          <p className="text-red">{peer.lastError}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-[0.45rem] border-t border-line-soft pt-[0.7rem]">
                      <div className="flex flex-wrap gap-[0.4rem]">
                        {peer.trustStatus === 'trusted' && (
                          <button
                            type="button"
                            onClick={() => {
                              selectServer(peer.id);
                              router.push('/server');
                            }}
                            className="inline-flex h-[1.95rem] items-center gap-[0.35rem] rounded-[0.36rem] bg-brand/20 px-[0.7rem] text-[0.76rem] font-medium text-white hover:bg-brand/30"
                          >
                            <ArrowRightLeft className="h-[0.8rem] w-[0.8rem]" />
                            {t('Open Dashboard')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectPeer(peer)}
                          className="inline-flex h-[1.95rem] items-center gap-[0.35rem] rounded-[0.36rem] border border-line-strong px-[0.7rem] text-[0.76rem] text-ink hover:border-brand/60 hover:text-white"
                        >
                          <Sliders className="h-[0.8rem] w-[0.8rem]" />
                          {t('Details & Permissions')}
                        </button>
                        {peer.trustStatus === 'trusted' && peer.supportsRemoteAdmin && canConnectRequest && (
                          <button
                            type="button"
                            onClick={() => setUpgradePeer(peer)}
                            className="inline-flex h-[1.95rem] items-center gap-[0.35rem] rounded-[0.36rem] border border-brand/40 bg-brand/10 px-[0.7rem] text-[0.76rem] text-brand-2 hover:bg-brand/20"
                          >
                            <ShieldCheck className="h-[0.8rem] w-[0.8rem]" />
                            {t('Request Access')}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-[0.35rem]">
                        {peer.trustStatus === 'trusted' && (
                          <button
                            type="button"
                            disabled={reconnectMut.isPending}
                            onClick={() => void reconnectMut.mutateAsync(peer.id)}
                            title={t('Check connection')}
                            className="inline-flex h-[1.95rem] items-center gap-[0.3rem] rounded-[0.36rem] border border-line px-[0.6rem] text-[0.74rem] text-ink-2 hover:border-brand/60 hover:text-white"
                          >
                            <RefreshCw className={`h-[0.78rem] w-[0.78rem] ${reconnectMut.isPending ? 'animate-spin' : ''}`} />
                          </button>
                        )}
                        {canConnectManage && peer.trustStatus === 'trusted' && (
                          <button
                            type="button"
                            onClick={() => setRevokeTarget(peer)}
                            className="inline-flex h-[1.95rem] items-center gap-[0.3rem] rounded-[0.36rem] border border-red/40 px-[0.65rem] text-[0.74rem] text-red hover:bg-red/10"
                          >
                            <ShieldOff className="h-[0.78rem] w-[0.78rem]" />
                            {t('Revoke')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'discover' && (
        <ConnectDiscoverTab
          discoveryEnabled={identityQ.data?.discoveryEnabled ?? true}
          canRequest={canConnectRequest}
          onConnectDiscovered={handleConnectDiscovered}
        />
      )}

      {activeTab === 'requests' && (
        <div className="space-y-[1rem]">
          <section className="rounded-card border border-line bg-panel p-[1rem]">
            <h3 className="text-[0.92rem] font-semibold text-white">{t('Incoming Requests')}</h3>
            {incomingPending.length === 0 ? (
              <p className="mt-[0.5rem] text-[0.8rem] text-ink-2">{t('No pending incoming connection requests.')}</p>
            ) : (
              <div className="mt-[0.75rem] space-y-[0.6rem]">
                {incomingPending.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-[0.75rem] rounded-[0.45rem] border border-amber/35 bg-amber/5 p-[0.85rem]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-[0.45rem]">
                        <span className="font-semibold text-white">{req.peerDisplayName}</span>
                        <span className="font-mono text-[0.74rem] text-ink-2">{req.peerAddress}</span>
                        {req.adminVerified && (
                          <span className="inline-flex items-center gap-[0.2rem] rounded-[0.25rem] bg-green/15 px-[0.4rem] py-[0.05rem] text-[0.68rem] text-green">
                            <CheckCircle2 className="h-[0.7rem] w-[0.7rem]" />
                            {req.verifiedAdminEmail}
                          </span>
                        )}
                      </div>
                      <p className="mt-[0.25rem] break-all font-mono text-[0.72rem] text-muted">
                        {t('Fingerprint')}: {req.peerFingerprint}
                      </p>
                      <p className="mt-[0.15rem] text-[0.74rem] text-ink-2">
                        {t('Requested scopes')}: {req.requestedScopes.join(', ')}
                      </p>
                    </div>
                    {canConnectApprove && (
                      <button
                        type="button"
                        onClick={() => setReviewRequest(req)}
                        className="h-[2.05rem] rounded-[0.4rem] bg-brand px-[0.9rem] text-[0.78rem] font-medium text-white hover:bg-brand/90"
                      >
                        {t('Review & Respond')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-card border border-line bg-panel p-[1rem]">
            <h3 className="text-[0.92rem] font-semibold text-white">{t('Outgoing Requests')}</h3>
            {outgoing.length === 0 ? (
              <p className="mt-[0.5rem] text-[0.8rem] text-ink-2">{t('No outgoing connection requests.')}</p>
            ) : (
              <div className="mt-[0.75rem] space-y-[0.55rem]">
                {outgoing.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-[0.7rem] rounded-[0.45rem] border border-line bg-panel-2/40 p-[0.8rem]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-[0.45rem]">
                        <span className="font-semibold text-white">{req.peerDisplayName}</span>
                        <span className="font-mono text-[0.73rem] text-ink-2">{req.peerAddress}</span>
                        <span
                          className={`rounded-[0.25rem] px-[0.4rem] py-[0.05rem] text-[0.68rem] font-medium uppercase ${
                            req.status === 'accepted'
                              ? 'bg-green/15 text-green'
                              : req.status === 'pending_approval' || req.status === 'connecting'
                                ? 'bg-amber/15 text-amber'
                                : 'bg-panel-3 text-muted'
                          }`}
                        >
                          {req.status === 'pending_approval' ? t('Pending Approval') : req.status}
                        </span>
                      </div>
                      <p className="mt-[0.2rem] text-[0.72rem] text-muted">
                        {new Date(req.createdAt).toLocaleString()} · {req.peerFingerprint}
                      </p>
                    </div>
                    {canConnectRequest && ['pending_approval', 'connecting'].includes(req.status) && (
                      <button
                        type="button"
                        disabled={cancelMut.isPending}
                        onClick={() => void cancelMut.mutateAsync(req.id)}
                        className="h-[1.95rem] rounded-[0.35rem] border border-line-strong px-[0.75rem] text-[0.76rem] text-ink-2 hover:text-white"
                      >
                        {t('Cancel Request')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-card border border-line bg-panel p-[1rem]">
            <h3 className="text-[0.92rem] font-semibold text-white">{t('Incoming Permission Requests')}</h3>
            {incomingPermPending.length === 0 ? (
              <p className="mt-[0.5rem] text-[0.8rem] text-ink-2">{t('No pending incoming permission upgrade requests.')}</p>
            ) : (
              <div className="mt-[0.75rem] space-y-[0.6rem]">
                {incomingPermPending.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-[0.75rem] rounded-[0.45rem] border border-amber/35 bg-amber/5 p-[0.85rem]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-[0.45rem]">
                        <span className="font-semibold text-white">{req.peerDisplayName}</span>
                        <span className="rounded-[0.25rem] bg-brand/15 px-[0.4rem] py-[0.05rem] font-mono text-[0.68rem] text-brand-2 uppercase">
                          {req.requestedAccessLevel}
                        </span>
                      </div>
                      <p className="mt-[0.2rem] text-[0.74rem] text-ink-2">
                        {t('Requested scopes ({count})', { count: req.requestedScopes.length })}: {req.requestedScopes.join(', ')}
                      </p>
                      {req.reason && <p className="mt-[0.15rem] text-[0.72rem] text-muted">{req.reason}</p>}
                    </div>
                    {canConnectApprove && (
                      <button
                        type="button"
                        onClick={() => setReviewPermRequest(req)}
                        className="h-[2.05rem] rounded-[0.4rem] bg-brand px-[0.9rem] text-[0.78rem] font-medium text-white hover:bg-brand/90"
                      >
                        {t('Review & Approve')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {outgoingPerm.length > 0 && (
            <section className="rounded-card border border-line bg-panel p-[1rem]">
              <h3 className="text-[0.92rem] font-semibold text-white">{t('Outgoing Permission Requests')}</h3>
              <div className="mt-[0.75rem] space-y-[0.55rem]">
                {outgoingPerm.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-[0.7rem] rounded-[0.45rem] border border-line bg-panel-2/40 p-[0.8rem]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-[0.45rem]">
                        <span className="font-semibold text-white">{req.peerDisplayName}</span>
                        <span className="rounded-[0.25rem] bg-panel-3 px-[0.4rem] py-[0.05rem] text-[0.68rem] text-ink-2 uppercase">
                          {req.status}
                        </span>
                      </div>
                      <p className="mt-[0.2rem] text-[0.72rem] text-muted">
                        {req.requestedAccessLevel} · {t('{count} scopes', { count: req.requestedScopes.length })}
                      </p>
                    </div>
                    {canConnectRequest && req.status === 'pending_approval' && (
                      <button
                        type="button"
                        disabled={cancelPermMut.isPending}
                        onClick={() => void cancelPermMut.mutateAsync(req.id)}
                        className="h-[1.95rem] rounded-[0.35rem] border border-line-strong px-[0.75rem] text-[0.76rem] text-ink-2 hover:text-white"
                      >
                        {t('Cancel')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {incomingHistory.length > 0 && (
            <section className="rounded-card border border-line bg-panel p-[1rem]">
              <h3 className="text-[0.92rem] font-semibold text-white">{t('Past Incoming Requests')}</h3>
              <div className="mt-[0.65rem] space-y-[0.45rem]">
                {incomingHistory.map((req) => (
                  <div key={req.id} className="flex items-center justify-between gap-[0.5rem] rounded-[0.4rem] border border-line-soft px-[0.75rem] py-[0.55rem] text-[0.78rem]">
                    <span className="text-white">{req.peerDisplayName} ({req.peerAddress})</span>
                    <span className="uppercase text-muted">{req.status}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === 'history' && <ConnectHistoryTab events={eventsQ.data ?? []} />}

      {activeTab === 'identity' && identityQ.data && (
        <ConnectIdentityTab
          identity={identityQ.data}
          canManage={canConnectManage}
          canApprove={canConnectApprove}
        />
      )}

      {inspectPeer && (
        <PeerDetailsDialog
          peer={inspectPeer}
          canManage={canConnectManage}
          onClose={() => setInspectPeer(null)}
        />
      )}

      {upgradePeer && (
        <RequestPermissionsDialog peer={upgradePeer} onClose={() => setUpgradePeer(null)} />
      )}

      {reviewRequest && (
        <IncomingRequestDialog
          request={reviewRequest}
          onClose={() => setReviewRequest(null)}
        />
      )}

      {reviewPermRequest && (
        <DecidePermissionRequestDialog
          request={reviewPermRequest}
          currentDelegatedUserId={peers.find((p) => p.id === reviewPermRequest.peerId)?.delegatedUserId ?? null}
          onClose={() => setReviewPermRequest(null)}
        />
      )}

      {revokeTarget && (
        <ConfirmDialog
          title={t('Revoke Connection')}
          body={t('Immediately revoke {name}? Access is blocked locally even if the remote server is offline.', {
            name: revokeTarget.displayName,
          })}
          confirm={t('Revoke Connection')}
          onClose={() => setRevokeTarget(null)}
          onConfirm={() =>
            revokeMut.mutateAsync(revokeTarget.id).then(() => {
              clearPeerCache(revokeTarget.id);
            })
          }
        />
      )}
    </div>
  );
}
