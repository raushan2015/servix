import {
  CONNECT_ROLE_LABELS,
  CONNECT_SCOPES,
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
  const [allowedUserIds, setAllowedUserIds] = useState<string[]>([]);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const membersQ = useConnectWorkspaceMembers(serverId, Boolean(peer) && canManage);
  const nonAdminMembers = (membersQ.data ?? []).filter(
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
    setAllowedUserIds(peer.allowedUserIds ?? []);
    setConfirmRevoke(false);
  }, [peer]);

  if (!peer) return null;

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
                disabled={!displayName.trim()}
                onPress={() =>
                  void updateMut
                    .mutateAsync({
                      id: peer.id,
                      displayName: displayName.trim(),
                      roleLabel,
                      inboundPermissions: inbound,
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
            <Text style={styles.label}>{t('Outbound Permissions')}</Text>
            <Text style={styles.mono}>{peer.outboundPermissions.join(', ') || '—'}</Text>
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
              <Text style={styles.sectionTitle}>{t('Inbound Permissions')}</Text>
              {CONNECT_SCOPES.map((s) => (
                <Switch
                  key={s}
                  label={s}
                  value={inbound.includes(s)}
                  onValueChange={() => toggleInbound(s)}
                />
              ))}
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
