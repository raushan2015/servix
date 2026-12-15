// Author: RAUSHAN KUMAR CHAUDHARY
import { CONNECT_PHASE1_SCOPES, type ConnectRequestView, type ConnectScope } from '@servix/types';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Sheet } from '@/components/sheet';
import { Switch } from '@/components/switch';
import { dateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';
import { useAcceptConnectionRequest, useRejectConnectionRequest } from '../api/actions';

export function IncomingRequestSheet({
  serverId,
  request,
  onClose,
}: {
  serverId: string;
  request: ConnectRequestView | null;
  onClose: () => void;
}) {
  const [grantedScopes, setGrantedScopes] = useState<ConnectScope[]>(['monitoring:read']);
  const acceptMut = useAcceptConnectionRequest(serverId);
  const rejectMut = useRejectConnectionRequest(serverId);

  useEffect(() => {
    if (!request) return;
    const valid = request.requestedScopes.filter((s): s is ConnectScope =>
      (CONNECT_PHASE1_SCOPES as readonly string[]).includes(s),
    );
    setGrantedScopes(valid.length ? valid : ['monitoring:read']);
  }, [request]);

  if (!request) return null;

  const busy = acceptMut.isPending || rejectMut.isPending;
  const toggle = (scope: ConnectScope) =>
    setGrantedScopes((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));

  return (
    <Sheet
      visible={Boolean(request)}
      title={t('Incoming Connection Request')}
      subtitle={request.peerDisplayName}
      onClose={onClose}
      footer={
        <View style={styles.footerRow}>
          <Button
            label={rejectMut.isPending ? t('Rejecting…') : t('Reject')}
            variant="danger"
            disabled={busy}
            onPress={() => void rejectMut.mutateAsync(request.id).then(onClose)}
          />
          <Button
            label={acceptMut.isPending ? t('Accepting…') : t('Accept Connection')}
            disabled={busy || grantedScopes.length === 0}
            onPress={() =>
              void acceptMut.mutateAsync({ id: request.id, grantedScopes }).then(onClose)
            }
          />
        </View>
      }
    >
      <View style={styles.stack}>
        <Card style={styles.card}>
          <Text style={styles.label}>{t('Server Address')}</Text>
          <Text style={styles.value}>{request.peerAddress}</Text>
          <Text style={styles.label}>{t('Identity Fingerprint')}</Text>
          <Text style={styles.mono}>{request.peerFingerprint}</Text>
          <Text style={styles.label}>{t('Administrator Identity')}</Text>
          <Text style={styles.value}>
            {request.adminVerified && request.verifiedAdminEmail
              ? `${request.verifiedAdminEmail} (${t('Verified')})`
              : t('Authenticated via pairing code')}
          </Text>
          <Text style={styles.label}>{t('Version & Security')}</Text>
          <Text style={styles.value}>
            Servix {request.peerAppVersion} · {request.transportSecurity}
          </Text>
          <Text style={styles.label}>{t('Requested At')}</Text>
          <Text style={styles.value}>{dateTime(request.createdAt)}</Text>
        </Card>

        <Text style={styles.sectionTitle}>{t('Grant Read-Only Permissions')}</Text>
        {CONNECT_PHASE1_SCOPES.map((s) => (
          <Switch key={s} label={s} value={grantedScopes.includes(s)} onValueChange={() => toggle(s)} />
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  card: { gap: 4 },
  footerRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
  label: { color: colors.muted, fontSize: 11, marginTop: 4 },
  value: { color: colors.ink, fontSize: 13 },
  mono: { color: colors.brand2, fontSize: 11.5, fontFamily: 'monospace' },
  sectionTitle: { color: colors.white, fontSize: 13.5, fontWeight: '700' },
});
