// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ConnectDiscoveredServer,
  ConnectDiscoveryResult,
  ConnectPairingCodeView,
  ConnectPeerView,
  ConnectPermissionRequestView,
  ConnectRequestView,
} from '@servix/types';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Section } from '@/components/section';
import { StatusPill } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import { copyToClipboard } from '@/lib/clipboard';
import { dateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import {
  useCancelConnectionRequest,
  useCancelPermissionRequest,
  useCreatePairingCode,
  useDiscoverServers,
  useResetConnectIdentity,
  useRotateConnectIdentity,
  useUpdateConnectIdentity,
} from './api/actions';
import {
  useConnectEvents,
  useConnectIdentity,
  useConnectPeers,
  useConnectPermissionRequests,
  useConnectRequests,
} from './api/queries';
import { AddPeerSheet } from './components/add-peer-sheet';
import { DecidePermissionRequestSheet } from './components/decide-permission-request-sheet';
import { IncomingRequestSheet } from './components/incoming-request-sheet';
import { PeerDetailsSheet } from './components/peer-details-sheet';
import { formatRoleLabel } from './components/remote-peer-banner';

type Tab = 'servers' | 'discover' | 'requests' | 'history' | 'identity';

export function ConnectView() {
  const router = useRouter();
  const { serverId, server, setActivePeerId, clearPeerCache } = useCurrentServer();
  const meQuery = useMe(serverId);
  const canRead = hasPermission(meQuery.data, 'connect:read');
  const canRequest = hasPermission(meQuery.data, 'connect:request');
  const canApprove = hasPermission(meQuery.data, 'connect:approve');
  const canManage = hasPermission(meQuery.data, 'connect:manage');

  const [tab, setTab] = useState<Tab>('servers');
  const [addOpen, setAddOpen] = useState<{ open: boolean; address?: string; port?: number }>({
    open: false,
  });
  const [reviewReq, setReviewReq] = useState<ConnectRequestView | null>(null);
  const [reviewPermReq, setReviewPermReq] = useState<ConnectPermissionRequestView | null>(null);
  const [inspectPeer, setInspectPeer] = useState<ConnectPeerView | null>(null);
  const [discovery, setDiscovery] = useState<ConnectDiscoveryResult | null>(null);
  const [pairingCode, setPairingCode] = useState<ConnectPairingCodeView | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [discoveryEnabled, setDiscoveryEnabled] = useState(true);
  const [confirmIdentityAction, setConfirmIdentityAction] = useState<'rotate' | 'reset' | null>(null);

  const identityQ = useConnectIdentity(serverId, canRead);
  const peersQ = useConnectPeers(serverId, canRead);
  const requestsQ = useConnectRequests(serverId, canRead);
  const permReqsQ = useConnectPermissionRequests(serverId, canRead);
  const eventsQ = useConnectEvents(serverId, 50, canRead);

  const discoverMut = useDiscoverServers(serverId);
  const cancelMut = useCancelConnectionRequest(serverId);
  const cancelPermMut = useCancelPermissionRequest(serverId);
  const updateIdMut = useUpdateConnectIdentity(serverId);
  const pairingMut = useCreatePairingCode(serverId);
  const rotateIdMut = useRotateConnectIdentity(serverId);
  const resetIdMut = useResetConnectIdentity(serverId);

  useEffect(() => {
    if (identityQ.data) {
      setDisplayName(identityQ.data.displayName);
      setDiscoveryEnabled(identityQ.data.discoveryEnabled);
    }
  }, [identityQ.data]);

  const peers = peersQ.data ?? [];
  const requests = requestsQ.data ?? [];
  const permRequests = permReqsQ.data ?? [];
  const incomingPending = requests.filter(
    (r) => r.direction === 'incoming' && r.status === 'pending_approval',
  );
  const incomingPermPending = permRequests.filter(
    (r) => r.direction === 'incoming' && r.status === 'pending_approval',
  );
  const outgoing = requests.filter((r) => r.direction === 'outgoing');
  const outgoingPerm = permRequests.filter((r) => r.direction === 'outgoing');

  const handleDiscover = async () => {
    const res = await discoverMut.mutateAsync();
    setDiscovery(res);
  };

  const handleConnectDiscovered = (srv: ConnectDiscoveredServer) => {
    const ip = srv.addresses[0] ?? srv.hostname;
    setAddOpen({ open: true, address: srv.tls ? `https://${ip}` : ip, port: srv.port });
  };

  return (
    <View style={styles.screen}>
      <AppHeader
        activeNav="connect"
        title={t('Servix Connect')}
        subtitle={identityQ.data?.displayName ?? server.name}
        rightSlot={
          canRequest ? (
            <Button
              label={t('Add')}
              size="sm"
              onPress={() => setAddOpen({ open: true })}
            />
          ) : undefined
        }
      />

      <View style={styles.tabBar}>
        {(
          [
            ['servers', t('Servers')],
            ['discover', t('Discover')],
            ['requests', incomingPending.length + incomingPermPending.length ? `${t('Requests')} (${incomingPending.length + incomingPermPending.length})` : t('Requests')],
            ['history', t('History')],
            ['identity', t('Identity')],
          ] as [Tab, string][]
        ).map(([k, label]) => (
          <Pressable
            key={k}
            onPress={() => setTab(k)}
            style={[styles.tabPill, tab === k && styles.tabPillActive]}
          >
            <Text style={[styles.tabText, tab === k && styles.tabTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={peersQ.isRefetching || requestsQ.isRefetching}
            onRefresh={() => {
              void identityQ.refetch();
              void peersQ.refetch();
              void requestsQ.refetch();
              void permReqsQ.refetch();
              void eventsQ.refetch();
            }}
          />
        }
      >
        {!canRead ? (
          <EmptyState
            title={t('Unavailable')}
            description={t('Servix Connect is only available for the host-owner workspace.')}
          />
        ) : null}

        {canRead && tab === 'servers' ? (
          <>
            <Card style={styles.localCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex1}>
                  <Text style={styles.localTitle}>
                    {identityQ.data?.displayName ?? server.name}
                  </Text>
                  <Text style={styles.monoSmall} numberOfLines={1}>
                    {identityQ.data?.fingerprint ?? '—'}
                  </Text>
                </View>
                <StatusPill label={t('Local')} tone="success" />
              </View>
              <View style={styles.btnRow}>
                <Button
                  label={t('Use Local')}
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setActivePeerId(null);
                    router.replace(`/${serverId}/(tabs)` as never);
                  }}
                />
                {canRequest ? (
                  <Button
                    label={t('Add Server')}
                    size="sm"
                    onPress={() => setAddOpen({ open: true })}
                  />
                ) : null}
              </View>
            </Card>

            {peers.length === 0 ? (
              <EmptyState
                title={t('No connected servers')}
                description={t('Discover Servix servers on LAN or add one manually.')}
                action={
                  canRequest ? (
                    <Button label={t('Add Server')} onPress={() => setAddOpen({ open: true })} />
                  ) : undefined
                }
              />
            ) : (
              <Card padded={false}>
                {peers.map((peer, idx) => {
                  const role = formatRoleLabel(peer.roleLabel, peer.customRoleLabel);
                  const online = peer.trustStatus === 'trusted' && peer.availabilityStatus === 'online';
                  return (
                    <ListRow
                      key={peer.id}
                      title={`${peer.displayName}${role ? ` (${role})` : ''}`}
                      subtitle={`${peer.primaryAddress} · ${peer.trustStatus === 'revoked' ? t('Revoked') : peer.availabilityStatus}`}
                      borderBottom={idx < peers.length - 1}
                      onPress={() => setInspectPeer(peer)}
                      trailing={
                        <View style={styles.trailing}>
                          <StatusPill
                            label={peer.trustStatus === 'revoked' ? t('Revoked') : online ? t('Online') : t('Offline')}
                            tone={peer.trustStatus === 'revoked' ? 'neutral' : online ? 'success' : 'danger'}
                          />
                          {peer.trustStatus === 'trusted' ? (
                            <Button
                              label={t('Open')}
                              size="sm"
                              variant="secondary"
                              onPress={() => {
                                setActivePeerId(peer.id);
                                router.replace(`/${serverId}/(tabs)` as never);
                              }}
                            />
                          ) : null}
                        </View>
                      }
                    />
                  );
                })}
              </Card>
            )}
          </>
        ) : null}

        {canRead && tab === 'discover' ? (
          <Section title={t('Local Network Discovery')}>
            <Button
              label={discoverMut.isPending ? t('Discovering…') : t('Discover Servers')}
              loading={discoverMut.isPending}
              onPress={() => void handleDiscover()}
            />
            {discovery?.warning ? <Text style={styles.warn}>{discovery.warning}</Text> : null}
            {discovery && discovery.servers.length === 0 ? (
              <EmptyState
                title={t('No servers discovered')}
                description={t('Use Add Server to enter an IP address, hostname, or URL manually.')}
              />
            ) : null}
            {discovery && discovery.servers.length > 0 ? (
              <Card padded={false}>
                {discovery.servers.map((srv, idx) => (
                  <ListRow
                    key={srv.installationId}
                    title={srv.displayName}
                    subtitle={`${srv.primaryUrl} · v${srv.protocolVersion}`}
                    borderBottom={idx < discovery.servers.length - 1}
                    trailing={
                      canRequest && srv.relationshipStatus !== 'connected' ? (
                        <Button
                          label={t('Connect')}
                          size="sm"
                          disabled={!srv.compatible}
                          onPress={() => handleConnectDiscovered(srv)}
                        />
                      ) : (
                        <StatusPill label={srv.relationshipStatus} tone="info" />
                      )
                    }
                  />
                ))}
              </Card>
            ) : null}
          </Section>
        ) : null}

        {canRead && tab === 'requests' ? (
          <>
            <Section title={t('Incoming Requests')}>
              {incomingPending.length === 0 ? (
                <Text style={styles.muted}>{t('No pending incoming connection requests.')}</Text>
              ) : (
                <Card padded={false}>
                  {incomingPending.map((req, idx) => (
                    <ListRow
                      key={req.id}
                      title={req.peerDisplayName}
                      subtitle={`${req.peerAddress} · ${req.adminVerified ? req.verifiedAdminEmail : t('Pairing code')}`}
                      borderBottom={idx < incomingPending.length - 1}
                      onPress={() => canApprove && setReviewReq(req)}
                      trailing={
                        canApprove ? (
                          <Button label={t('Review')} size="sm" onPress={() => setReviewReq(req)} />
                        ) : undefined
                      }
                    />
                  ))}
                </Card>
              )}
            </Section>

            <Section title={t('Outgoing Requests')}>
              {outgoing.length === 0 ? (
                <Text style={styles.muted}>{t('No outgoing connection requests.')}</Text>
              ) : (
                <Card padded={false}>
                  {outgoing.map((req, idx) => (
                    <ListRow
                      key={req.id}
                      title={req.peerDisplayName}
                      subtitle={`${req.peerAddress} · ${req.status}`}
                      borderBottom={idx < outgoing.length - 1}
                      trailing={
                        canRequest && ['pending_approval', 'connecting'].includes(req.status) ? (
                          <Button
                            label={t('Cancel')}
                            size="sm"
                            variant="secondary"
                            onPress={() => void cancelMut.mutateAsync(req.id)}
                          />
                        ) : (
                          <StatusPill
                            label={req.status}
                            tone={req.status === 'accepted' ? 'success' : 'neutral'}
                          />
                        )
                      }
                    />
                  ))}
                </Card>
              )}
            </Section>

            <Section title={t('Incoming Permission Requests')}>
              {incomingPermPending.length === 0 ? (
                <Text style={styles.muted}>{t('No pending incoming permission requests.')}</Text>
              ) : (
                <Card padded={false}>
                  {incomingPermPending.map((req, idx) => (
                    <ListRow
                      key={req.id}
                      title={req.peerDisplayName}
                      subtitle={`${req.requestedAccessLevel} · ${t('{count} scopes', { count: req.requestedScopes.length })}`}
                      borderBottom={idx < incomingPermPending.length - 1}
                      onPress={() => canApprove && setReviewPermReq(req)}
                      trailing={
                        canApprove ? (
                          <Button label={t('Review')} size="sm" onPress={() => setReviewPermReq(req)} />
                        ) : undefined
                      }
                    />
                  ))}
                </Card>
              )}
            </Section>

            {outgoingPerm.length > 0 ? (
              <Section title={t('Outgoing Permission Requests')}>
                <Card padded={false}>
                  {outgoingPerm.map((req, idx) => (
                    <ListRow
                      key={req.id}
                      title={req.peerDisplayName}
                      subtitle={`${req.requestedAccessLevel} · ${req.status}`}
                      borderBottom={idx < outgoingPerm.length - 1}
                      trailing={
                        canRequest && req.status === 'pending_approval' ? (
                          <Button
                            label={t('Cancel')}
                            size="sm"
                            variant="secondary"
                            onPress={() => void cancelPermMut.mutateAsync(req.id)}
                          />
                        ) : (
                          <StatusPill label={req.status} tone="info" />
                        )
                      }
                    />
                  ))}
                </Card>
              </Section>
            ) : null}
          </>
        ) : null}

        {canRead && tab === 'history' ? (
          <Section title={t('Connection History')}>
            {(eventsQ.data ?? []).length === 0 ? (
              <Text style={styles.muted}>{t('No connection history events yet.')}</Text>
            ) : (
              <Card padded={false}>
                {(eventsQ.data ?? []).map((ev, idx, arr) => (
                  <ListRow
                    key={ev.id}
                    title={`${ev.peerName ?? t('Installation')} · ${ev.kind}`}
                    subtitle={`${ev.detail ?? ''} · ${dateTime(ev.createdAt)}`}
                    borderBottom={idx < arr.length - 1}
                  />
                ))}
              </Card>
            )}
          </Section>
        ) : null}

        {canRead && tab === 'identity' && identityQ.data ? (
          <View style={styles.stack}>
            {identityQ.data.cloneDetected ? (
              <Card style={styles.cloneCard}>
                <Text style={styles.cloneTitle}>{t('Cloned installation detected')}</Text>
                <Text style={styles.muted}>
                  {t('Reset this installation identity so cloned servers never share keys or credentials.')}
                </Text>
                {canManage ? (
                  <Button
                    label={t('Reset Identity')}
                    variant="danger"
                    onPress={() => setConfirmIdentityAction('reset')}
                  />
                ) : null}
              </Card>
            ) : null}

            <Card style={styles.localCard}>
              <Text style={styles.label}>{t('Installation ID')}</Text>
              <Text style={styles.monoSmall}>{identityQ.data.installationId}</Text>
              <Text style={styles.label}>{t('Fingerprint')}</Text>
              <Text style={styles.monoSmall}>{identityQ.data.fingerprint}</Text>
              <TextField
                label={t('Display Name')}
                value={displayName}
                onChangeText={setDisplayName}
                editable={canManage}
              />
              <Switch
                label={t('Local network mDNS discovery')}
                value={discoveryEnabled}
                disabled={!canManage}
                onValueChange={setDiscoveryEnabled}
              />
              {canManage ? (
                <Button
                  label={updateIdMut.isPending ? t('Saving…') : t('Save Settings')}
                  loading={updateIdMut.isPending}
                  onPress={() =>
                    void updateIdMut.mutateAsync({
                      displayName: displayName.trim(),
                      discoveryEnabled,
                    })
                  }
                />
              ) : null}
            </Card>

            {canApprove ? (
              <Card style={styles.localCard}>
                <Text style={styles.localTitle}>{t('One-Time Pairing Code')}</Text>
                <Button
                  label={pairingMut.isPending ? t('Generating…') : t('Generate Pairing Code')}
                  variant="secondary"
                  onPress={() => void pairingMut.mutateAsync().then(setPairingCode)}
                />
                {pairingCode ? (
                  <Pressable
                    onPress={() => void copyToClipboard(pairingCode.code)}
                    style={styles.codeBox}
                  >
                    <Text style={styles.codeText}>{pairingCode.code}</Text>
                    <Text style={styles.muted}>
                      {t('Tap to copy · expires {time}', {
                        time: dateTime(pairingCode.expiresAt),
                      })}
                    </Text>
                  </Pressable>
                ) : null}
              </Card>
            ) : null}

            {canManage ? (
              <View style={styles.btnRow}>
                <Button
                  label={t('Rotate Keys')}
                  variant="secondary"
                  onPress={() => setConfirmIdentityAction('rotate')}
                />
                <Button
                  label={t('Reset Identity')}
                  variant="danger"
                  onPress={() => setConfirmIdentityAction('reset')}
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <AddPeerSheet
        visible={addOpen.open}
        serverId={serverId}
        initialAddress={addOpen.address}
        initialPort={addOpen.port}
        onClose={() => setAddOpen({ open: false })}
      />

      <IncomingRequestSheet
        serverId={serverId}
        request={reviewReq}
        onClose={() => setReviewReq(null)}
      />

      <DecidePermissionRequestSheet
        serverId={serverId}
        request={reviewPermReq}
        currentDelegatedUserId={peers.find((p) => p.id === reviewPermReq?.peerId)?.delegatedUserId ?? null}
        onClose={() => setReviewPermReq(null)}
      />

      <PeerDetailsSheet
        serverId={serverId}
        peer={inspectPeer}
        canManage={canManage}
        onRevoked={(id) => clearPeerCache(id)}
        onClose={() => setInspectPeer(null)}
      />

      <ConfirmSheet
        visible={Boolean(confirmIdentityAction)}
        title={
          confirmIdentityAction === 'reset'
            ? t('Reset Installation Identity')
            : t('Rotate Identity Keys')
        }
        message={
          confirmIdentityAction === 'reset'
            ? t('Generate a new Installation ID and keys and revoke all existing peers?')
            : t('Rotate cryptographic identity keys? Peers may require re-verification.')
        }
        confirmLabel={t('Confirm')}
        danger
        loading={rotateIdMut.isPending || resetIdMut.isPending}
        onCancel={() => setConfirmIdentityAction(null)}
        onConfirm={() => {
          const p =
            confirmIdentityAction === 'reset'
              ? resetIdMut.mutateAsync()
              : rotateIdMut.mutateAsync();
          void p.then(() => setConfirmIdentityAction(null));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.app },
  content: { padding: spacing.lg, gap: spacing.md },
  stack: { gap: spacing.md },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tabPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tabPillActive: { borderColor: colors.brand, backgroundColor: colors.navPill },
  tabText: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  tabTextActive: { color: colors.white },
  localCard: { gap: spacing.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  flex1: { flex: 1 },
  localTitle: { color: colors.white, fontSize: 15, fontWeight: '700' },
  monoSmall: { color: colors.brand2, fontSize: 11.5, fontFamily: 'monospace' },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  warn: { color: colors.amber, fontSize: 12.5 },
  muted: { color: colors.ink2, fontSize: 12.5 },
  label: { color: colors.muted, fontSize: 11 },
  cloneCard: { gap: spacing.sm, borderColor: colors.red },
  cloneTitle: { color: colors.red, fontSize: 14.5, fontWeight: '700' },
  codeBox: {
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.green2,
    backgroundColor: 'rgba(23, 230, 127, 0.08)',
    gap: 4,
  },
  codeText: { color: colors.white, fontSize: 16, fontWeight: '700', fontFamily: 'monospace' },
});
