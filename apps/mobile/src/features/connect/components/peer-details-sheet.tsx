// Author: RAUSHAN KUMAR CHAUDHARY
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
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { Sheet } from '@/components/sheet';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { dateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import {
  useReconnectConnectPeer,
  useRevokeConnectPeer,
  useRotatePeerCredentials,
  useUpdateConnectPeer,
} from '../api/actions';
import { useConnectWorkspaceMembers } from '../api/queries';
import { RequestPermissionsSheet } from './request-permissions-sheet';

const WRITE_SET = new Set<string>(CONNECT_WRITE_OR_STREAM_SCOPES);

export function PeerDetailsSheet({
  serverId,
  peer,
  canManage,
  onRevoked,
  onClose,
}: {
  serverId: string;
  peer: ConnectPeerView | null;
  canManage: boolean;
  onRevoked: (peerId: string) => void;
  onClose: () => void;
}) {
  const [displayName, setDisplayName] = useState('');
  const [roleLabel, setRoleLabel] = useState<ConnectRoleLabel | null>(null);
  const [inbound, setInbound] = useState<ConnectScope[]>(['monitoring:read']);
  const [delegatedUserId, setDelegatedUserId] = useState<string | null>(null);
  const [allowedUserIds, setAllowedUserIds] = useState<string[]>([]);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [openUpgrade, setOpenUpgrade] = useState(false);

  const membersQ = useConnectWorkspaceMembers(serverId, Boolean(peer) && canManage);
  const allMembers = membersQ.data ?? [];
  const nonAdminMembers = allMembers.filter(
    (m) => m.role === 'operator' || m.role === 'viewer',
  );

  const updateMut = useUpdateConnectPeer(serverId);
  const reconnectMut = useReconnectConnectPeer(serverId);
  const rotateMut = useRotatePeerCredentials(serverId);
  const revokeMut = useRevokeConnectPeer(serverId);

  useEffect(() => {
    if (!peer) return;
    setDisplayName(peer.displayName);
    setRoleLabel(peer.roleLabel);
    setInbound(
      peer.inboundPermissions.filter((s): s is ConnectScope =>
        (CONNECT_SCOPES as readonly string[]).includes(s),
      ),
    );
    setDelegatedUserId(peer.delegatedUserId ?? null);
    setAllowedUserIds(peer.allowedUserIds ?? []);
    setConfirmRevoke(false);
    setOpenUpgrade(false);
  }, [peer]);

  if (!peer) return null;

  const needsDelegation = inbound.some((s) => WRITE_SET.has(s));

  const toggleInbound = (s: ConnectScope) =>
    setInbound((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const toggleUserAccess = (userId: string) =>
    setAllowedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );

  return (
    <>
      <Sheet
        visible={Boolean(peer)}
        title={peer.displayName}
        subtitle={peer.primaryAddress}
        onClose={onClose}
        footer={
          <View style={styles.footerRow}>
            <Button label={t('Close')} variant="secondary" onPress={onClose} />
            {canManage ? (
              <Button
                label={updateMut.isPending ? t('Saving…') : t('Save')}
                loading={updateMut.isPending}
                disabled={!displayName.trim() || (needsDelegation && !delegatedUserId)}
                onPress={() =>
                  void updateMut
                    .mutateAsync({
                      id: peer.id,
                      displayName: displayName.trim(),
                      roleLabel,
                      inboundPermissions: inbound,
                      delegatedUserId,
                      allowedUserIds,
                    })
                    .then(onClose)
                }
              />
            ) : null}
          </View>
        }
      >
        <View style={styles.stack}>
          <Card style={styles.card}>
            <Text style={styles.label}>{t('Status')}</Text>
            <Text style={styles.value}>
              {peer.trustStatus} · {peer.availabilityStatus}
              {peer.lastLatencyMs != null ? ` (${peer.lastLatencyMs} ms)` : ''}
            </Text>
            <Text style={styles.label}>{t('Identity Fingerprint')}</Text>
            <Text style={styles.mono}>{peer.fingerprint}</Text>
            <Text style={styles.label}>{t('Last Communication')}</Text>
            <Text style={styles.value}>
              {peer.lastSeenAt ? dateTime(peer.lastSeenAt) : '—'}
            </Text>
            <Text style={styles.label}>{t('Outbound Access ({level})', { level: peer.outboundAccessLevel })}</Text>
            <Text style={styles.mono}>{peer.outboundPermissions.join(', ') || '—'}</Text>
            {peer.delegatedUserEmail ? (
              <>
                <Text style={styles.label}>{t('Delegated Account')}</Text>
                <Text style={styles.value}>
                  {peer.delegatedUserName ? `${peer.delegatedUserName} (${peer.delegatedUserEmail})` : peer.delegatedUserEmail}
                </Text>
              </>
            ) : null}
            {peer.lastError ? <Text style={styles.err}>{peer.lastError}</Text> : null}
          </Card>

          {peer.trustStatus === 'trusted' ? (
            <View style={styles.btnRow}>
              <Button
                label={reconnectMut.isPending ? t('Checking…') : t('Reconnect')}
                size="sm"
                variant="secondary"
                onPress={() => void reconnectMut.mutateAsync(peer.id)}
              />
              {peer.supportsRemoteAdmin ? (
                <Button
                  label={t('Request Access')}
                  size="sm"
                  variant="secondary"
                  onPress={() => setOpenUpgrade(true)}
                />
              ) : null}
              {canManage ? (
                <>
                  <Button
                    label={rotateMut.isPending ? t('Rotating…') : t('Rotate Key')}
                    size="sm"
                    variant="secondary"
                    onPress={() => void rotateMut.mutateAsync(peer.id)}
                  />
                  <Button
                    label={t('Revoke')}
                    size="sm"
                    variant="danger"
                    onPress={() => setConfirmRevoke(true)}
                  />
                </>
              ) : null}
            </View>
          ) : null}

          {canManage ? (
            <View style={styles.stack}>
              <TextField
                label={t('Display Label')}
                value={displayName}
                onChangeText={setDisplayName}
              />
              <Text style={styles.label}>{t('Environment Role')}</Text>
              <View style={styles.roleRow}>
                {CONNECT_ROLE_LABELS.filter((r) => r !== 'custom').map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => setRoleLabel(roleLabel === r ? null : r)}
                    style={[styles.rolePill, roleLabel === r && styles.rolePillActive]}
                  >
                    <Text style={[styles.roleText, roleLabel === r && styles.roleTextActive]}>
                      {r}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.sectionTitle}>{t('Inbound Permissions ({level})', { level: peer.inboundAccessLevel })}</Text>
              <View style={styles.roleRow}>
                <Pressable
                  onPress={() => setInbound([...CONNECT_READ_ONLY_SCOPES])}
                  style={styles.rolePill}
                >
                  <Text style={styles.roleText}>{t('Read-Only')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setInbound([...CONNECT_FULL_ADMIN_SCOPES])}
                  style={styles.rolePill}
                >
                  <Text style={styles.roleText}>{t('Full Admin')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setInbound([])}
                  style={styles.rolePill}
                >
                  <Text style={styles.roleText}>{t('Clear')}</Text>
                </Pressable>
              </View>
              {CONNECT_SCOPE_CATALOG.map((item) => (
                <Switch
                  key={item.scope}
                  label={t(item.label)}
                  description={item.scope}
                  value={inbound.includes(item.scope)}
                  onValueChange={() => toggleInbound(item.scope)}
                />
              ))}
              <Text style={styles.sectionTitle}>{t('Delegated Local Account')}</Text>
              <Text style={styles.mutedNote}>
                {t('Required when granting inbound administration or terminal scopes.')}
              </Text>
              <View style={styles.roleRow}>
                <Pressable
                  onPress={() => setDelegatedUserId(null)}
                  style={[styles.rolePill, !delegatedUserId && styles.rolePillActive]}
                >
                  <Text style={[styles.roleText, !delegatedUserId && styles.roleTextActive]}>
                    {t('None')}
                  </Text>
                </Pressable>
                {allMembers.map((m) => (
                  <Pressable
                    key={m.userId}
                    onPress={() => setDelegatedUserId(m.userId)}
                    style={[styles.rolePill, delegatedUserId === m.userId && styles.rolePillActive]}
                  >
                    <Text
                      style={[
                        styles.roleText,
                        delegatedUserId === m.userId && styles.roleTextActive,
                      ]}
                    >
                      {m.name} ({m.role})
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.sectionTitle}>{t('User Access (Operators & Viewers)')}</Text>
              <Text style={styles.mutedNote}>
                {t('Administrators always have access. Operators and viewers only see this server when granted below.')}
              </Text>
              {nonAdminMembers.length === 0 ? (
                <Text style={styles.mutedNote}>{t('No operator or viewer accounts exist.')}</Text>
              ) : (
                nonAdminMembers.map((m) => (
                  <Switch
                    key={m.userId}
                    label={`${m.name} (${m.role})`}
                    value={allowedUserIds.includes(m.userId)}
                    onValueChange={() => toggleUserAccess(m.userId)}
                  />
                ))
              )}
            </View>
          ) : null}
        </View>
      </Sheet>

      <RequestPermissionsSheet
        serverId={serverId}
        peer={openUpgrade ? peer : null}
        onClose={() => setOpenUpgrade(false)}
      />

      <ConfirmSheet
        visible={confirmRevoke}
        title={t('Revoke Connection')}
        message={t('Immediately revoke trust for {name}?', { name: peer.displayName })}
        confirmLabel={t('Revoke')}
        danger
        loading={revokeMut.isPending}
        onCancel={() => setConfirmRevoke(false)}
        onConfirm={() => {
          void revokeMut.mutateAsync(peer.id).then(() => {
            setConfirmRevoke(false);
            onRevoked(peer.id);
            onClose();
          });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  card: { gap: 4 },
  footerRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  label: { color: colors.muted, fontSize: 11, marginTop: 4 },
  value: { color: colors.ink, fontSize: 13 },
  mono: { color: colors.brand2, fontSize: 11.5, fontFamily: 'monospace' },
  err: { color: colors.red, fontSize: 12, marginTop: 4 },
  mutedNote: { color: colors.ink2, fontSize: 11.5 },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  rolePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  rolePillActive: { borderColor: colors.brand, backgroundColor: colors.navPill },
  roleText: { color: colors.ink2, fontSize: 12, textTransform: 'capitalize' },
  roleTextActive: { color: colors.white, fontWeight: '600' },
  sectionTitle: { color: colors.white, fontSize: 13, fontWeight: '700' },
});
